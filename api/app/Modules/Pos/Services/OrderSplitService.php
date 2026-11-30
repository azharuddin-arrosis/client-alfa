<?php

namespace App\Modules\Pos\Services;

use App\Modules\Pos\Models\Order;
use App\Modules\Pos\Models\OrderEvent;
use App\Modules\Pos\Models\OrderItem;
use App\Modules\Pos\Models\OrderSplit;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Split bill (per item / seat / custom) dan merge bill.
 *
 * Model split: TIDAK membuat order turunan. Split hanya baris `order_splits`
 * + menandai `order_items.split_id`. Jumlah split dialokasikan proporsional
 * dari grand_total (yang sudah memuat service + pajak), sehingga saat semua
 * item di-split total sub-tagihan = grand_total order.
 */
class OrderSplitService
{
    /**
     * @param  array<int, array{item_id?:int, 0?:int, qty?:int, label?:string|null}>  $lines
     * @return \Illuminate\Support\Collection<int, OrderSplit>
     */
    public function splitByItems(Order $order, array $lines): \Illuminate\Support\Collection
    {
        $this->assertSplittable($order);

        return DB::transaction(function () use ($order, $lines) {
            $items = $order->items()->get()->keyBy('id');
            $selected = [];

            foreach ($lines as $line) {
                $itemId = (int) (is_array($line) ? ($line['item_id'] ?? $line[0] ?? 0) : $line);
                $qty = is_array($line) ? ($line['qty'] ?? null) : null;
                $item = $items->get($itemId);

                if (! $item) {
                    throw ValidationException::withMessages([
                        'items' => ["Item {$itemId} bukan bagian dari order ini."],
                    ]);
                }

                if ($qty !== null && (int) $qty > (int) $item->qty) {
                    throw ValidationException::withMessages([
                        'items' => ["Qty item {$item->name} melebihi jumlah di order."],
                    ]);
                }

                $selected[] = [
                    'item' => $item,
                    'label' => is_array($line) ? ($line['label'] ?? null) : null,
                ];
            }

            if ($selected === []) {
                throw ValidationException::withMessages(['items' => ['Pilih minimal satu item untuk di-split.']]);
            }

            $this->resetSplits($order);

            $weights = array_map(fn ($row) => (int) $row['item']->line_total, $selected);
            $selectedIds = array_unique(array_map(fn ($row) => (int) $row['item']->id, $selected));
            $allCovered = count($selectedIds) === $items->count();
            $amounts = $this->allocate($weights, (int) $order->grand_total, $allCovered);

            $splits = [];

            foreach ($selected as $index => $row) {
                /** @var OrderItem $item */
                $item = $row['item'];

                $split = OrderSplit::create([
                    'order_id' => $order->id,
                    'label' => $row['label'] ?: "Item {$item->name}",
                    'type' => 'item',
                    'amount' => $amounts[$index],
                    'paid_total' => 0,
                    'status' => 'open',
                ]);

                $item->update(['split_id' => $split->id]);
                $splits[] = $split;
            }

            $this->log($order, 'split', [
                'type' => 'item',
                'splits' => array_map(fn (OrderSplit $split) => [
                    'id' => $split->id,
                    'label' => $split->label,
                    'amount' => $split->amount,
                ], $splits),
            ]);

            return collect($splits);
        });
    }

    /**
     * @param  array<int, array{seat_no?:int, 0?:int, label?:string|null}>  $seats
     * @return \Illuminate\Support\Collection<int, OrderSplit>
     */
    public function splitBySeat(Order $order, array $seats): \Illuminate\Support\Collection
    {
        $this->assertSplittable($order);

        return DB::transaction(function () use ($order, $seats) {
            $items = $order->items()->get();

            $normalized = [];

            foreach ($seats as $seat) {
                $seatNo = (int) (is_array($seat) ? ($seat['seat_no'] ?? $seat[0] ?? 0) : $seat);
                $normalized[$seatNo] = [
                    'seat_no' => $seatNo,
                    'label' => is_array($seat) ? ($seat['label'] ?? null) : null,
                ];
            }

            if ($normalized === []) {
                throw ValidationException::withMessages(['seats' => ['Pilih minimal satu seat.']]);
            }

            $this->resetSplits($order);

            $weights = [];
            $covered = 0;

            foreach (array_keys($normalized) as $seatNo) {
                $seatItems = $items->where('seat_no', $seatNo);
                $weights[] = (int) $seatItems->sum('line_total');
                $covered += (int) $seatItems->sum('line_total');
            }

            $allCovered = $covered === (int) $items->sum('line_total') && $items->every(fn ($item) => $item->seat_no !== null && array_key_exists((int) $item->seat_no, $normalized));
            $amounts = $this->allocate($weights, (int) $order->grand_total, $allCovered);

            if (! $allCovered) {
                // Seat tanpa item: bagi rata sisa tagihan ke seat kosong (atau seat terakhir).
                $remaining = max(0, (int) $order->grand_total - array_sum($amounts));
                $emptyIndexes = array_keys(array_filter($weights, fn ($weight) => $weight === 0));
                $targets = $emptyIndexes !== [] ? $emptyIndexes : [count($amounts) - 1];

                $share = intdiv($remaining, count($targets));
                $extra = $remaining - ($share * count($targets));

                foreach ($targets as $index) {
                    $amounts[$index] += $share;
                }

                $amounts[$targets[0]] += $extra;
            }

            $splits = [];
            $index = 0;

            foreach ($normalized as $seatNo => $row) {
                $split = OrderSplit::create([
                    'order_id' => $order->id,
                    'label' => $row['label'] ?: "Seat {$seatNo}",
                    'type' => 'seat',
                    'amount' => $amounts[$index],
                    'paid_total' => 0,
                    'status' => 'open',
                ]);

                OrderItem::query()
                    ->where('order_id', $order->id)
                    ->where('seat_no', $seatNo)
                    ->update(['split_id' => $split->id]);

                $splits[] = $split;
                $index++;
            }

            $this->log($order, 'split', [
                'type' => 'seat',
                'splits' => array_map(fn (OrderSplit $split) => [
                    'id' => $split->id,
                    'label' => $split->label,
                    'amount' => $split->amount,
                ], $splits),
            ]);

            return collect($splits);
        });
    }

    /**
     * @param  array<int, array{label:string, amount:int}>  $entries
     * @return \Illuminate\Support\Collection<int, OrderSplit>
     */
    public function splitCustom(Order $order, array $entries): \Illuminate\Support\Collection
    {
        $this->assertSplittable($order);

        $total = 0;

        foreach ($entries as $entry) {
            $total += (int) ($entry['amount'] ?? 0);
        }

        if ($total <= 0) {
            throw ValidationException::withMessages(['custom' => ['Total split harus lebih dari 0.']]);
        }

        if ($total > (int) $order->grand_total) {
            throw ValidationException::withMessages([
                'custom' => ['Total split melebihi grand total order.'],
            ]);
        }

        return DB::transaction(function () use ($order, $entries) {
            $this->resetSplits($order);

            $splits = [];

            foreach ($entries as $entry) {
                $splits[] = OrderSplit::create([
                    'order_id' => $order->id,
                    'label' => $entry['label'] ?: 'Split custom',
                    'type' => 'custom',
                    'amount' => (int) $entry['amount'],
                    'paid_total' => 0,
                    'status' => 'open',
                ]);
            }

            $this->log($order, 'split', [
                'type' => 'custom',
                'splits' => array_map(fn (OrderSplit $split) => [
                    'id' => $split->id,
                    'label' => $split->label,
                    'amount' => $split->amount,
                ], $splits),
            ]);

            return collect($splits);
        });
    }

    /**
     * Gabungkan order lain ke `$target`; order asal ditandai void + reason "merged".
     *
     * @param  array<int, int>  $orderIds
     */
    public function merge(Order $target, array $orderIds): Order
    {
        return DB::transaction(function () use ($target, $orderIds) {
            $sources = Order::query()
                ->whereIn('id', array_map('intval', $orderIds))
                ->whereKeyNot($target->id)
                ->lockForUpdate()
                ->get();

            if ($sources->isEmpty()) {
                throw ValidationException::withMessages(['order_ids' => ['Tidak ada order yang bisa digabung.']]);
            }

            $totals = [
                'subtotal' => (int) $target->subtotal,
                'discount_total' => (int) $target->discount_total,
                'service_total' => (int) $target->service_total,
                'tax_total' => (int) $target->tax_total,
                'rounding_total' => (int) $target->rounding_total,
                'grand_total' => (int) $target->grand_total,
                'deposit_amount' => (int) $target->deposit_amount,
            ];

            foreach ($sources as $source) {
                if ((int) $source->branch_id !== (int) $target->branch_id) {
                    throw ValidationException::withMessages(['order_ids' => ['Order harus dari cabang yang sama.']]);
                }

                if ($source->status !== 'open') {
                    throw ValidationException::withMessages(['order_ids' => ["Order {$source->code} tidak berstatus open."]]);
                }

                $source->items()->update(['order_id' => $target->id]);
                $source->payments()->update(['order_id' => $target->id]);
                $source->splits()->update(['order_id' => $target->id]);

                foreach ($totals as $column => $value) {
                    $totals[$column] = $value + (int) $source->{$column};
                }

                $source->update([
                    'status' => 'void',
                    'voided_at' => now(),
                    'void_reason' => 'merged',
                    'parent_order_id' => $target->id,
                ]);

                $this->log($source, 'merge', [
                    'merged_into' => $target->id,
                    'merged_into_code' => $target->code,
                ]);
            }

            $target->update($totals);

            $this->log($target, 'merge', [
                'merged_order_ids' => $sources->pluck('id')->all(),
                'merged_codes' => $sources->pluck('code')->all(),
            ]);

            return $target->fresh(['items', 'payments', 'splits']);
        });
    }

    /**
     * Alokasikan total ke bobot proporsional. Bila $exact, hasil dijumlah tepat $total.
     *
     * @param  array<int, int>  $weights
     * @return array<int, int>
     */
    private function allocate(array $weights, int $total, bool $exact): array
    {
        $sum = array_sum($weights);

        if ($sum <= 0) {
            $count = max(1, count($weights));
            $share = intdiv($total, $count);
            $amounts = array_fill(0, count($weights), $share);
            $amounts[count($amounts) - 1] += $total - ($share * $count);

            return $amounts;
        }

        $amounts = array_map(
            fn ($weight) => $exact
                ? (int) round($weight * $total / $sum)
                : (int) floor($weight * $total / $sum),
            $weights,
        );

        if ($exact) {
            $last = count($amounts) - 1;
            $amounts[$last] += $total - array_sum($amounts);
        }

        return $amounts;
    }

    private function assertSplittable(Order $order): void
    {
        if ($order->status !== 'open') {
            throw ValidationException::withMessages(['order' => ['Order sudah dibayar atau dibatalkan.']]);
        }

        if ($order->splits()->where('status', 'paid')->exists()) {
            throw ValidationException::withMessages(['order' => ['Split yang sudah dibayar tidak bisa diubah.']]);
        }
    }

    private function resetSplits(Order $order): void
    {
        $order->items()->update(['split_id' => null]);
        $order->splits()->delete();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function log(Order $order, string $type, array $payload = []): void
    {
        OrderEvent::create([
            'order_id' => $order->id,
            'type' => $type,
            'payload' => $payload,
            'user_id' => auth()->id(),
            'created_at' => now(),
        ]);
    }
}
