<?php

namespace App\Modules\Transfer\Services;

use App\Models\User;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\StockService;
use App\Modules\Transfer\Models\StockTransfer;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class TransferService
{
    public function __construct(private readonly StockService $stock)
    {
    }

    /**
     * @param  array{
     *   from_branch_id:int, to_branch_id:int, note?:string|null,
     *   items:list<array{inventory_item_id:int, qty:numeric, unit_cost?:int}>
     * }  $data
     */
    public function create(User $user, array $data): StockTransfer
    {
        return DB::transaction(function () use ($user, $data) {
            if ($data['from_branch_id'] === $data['to_branch_id']) {
                throw ValidationException::withMessages([
                    'to_branch_id' => ['Cabang asal dan tujuan tidak boleh sama.'],
                ]);
            }

            $transfer = StockTransfer::create([
                'code' => $this->nextCode(),
                'from_branch_id' => $data['from_branch_id'],
                'to_branch_id' => $data['to_branch_id'],
                'status' => 'draft',
                'requested_by' => $user->id,
                'note' => $data['note'] ?? null,
            ]);

            foreach ($data['items'] as $line) {
                $item = InventoryItem::findOrFail($line['inventory_item_id']);
                $transfer->items()->create([
                    'inventory_item_id' => $item->id,
                    'qty' => $line['qty'],
                    'unit_cost' => (int) ($line['unit_cost'] ?? $item->average_cost),
                    'received_qty' => 0,
                ]);
            }

            return $transfer->load('items.item', 'fromBranch', 'toBranch');
        });
    }

    /**
     * Validasi ketersediaan stok di gudang asal sebelum dikirim.
     */
    public function submit(StockTransfer $transfer, Warehouse $fromWarehouse): StockTransfer
    {
        $this->ensureStatus($transfer, ['draft']);

        foreach ($transfer->items as $line) {
            $available = (float) $this->stock->currentQty($fromWarehouse, $line->item);
            if ($available + 0.0001 < (float) $line->qty) {
                throw ValidationException::withMessages([
                    'items' => ["Stok {$line->item->name} tidak cukup: tersedia {$available} {$line->item->base_uom}."],
                ]);
            }
        }

        // Status belum berubah; ini pre-flight sebelum tombol Kirim.
        return $transfer;
    }

    public function send(User $user, StockTransfer $transfer, Warehouse $fromWarehouse): StockTransfer
    {
        $this->ensureStatus($transfer, ['draft']);

        if (! BranchScope::canAccessBranch($user, $fromWarehouse->branch_id)
            || $fromWarehouse->branch_id !== $transfer->from_branch_id) {
            throw ValidationException::withMessages([
                'warehouse_id' => ['Gudang asal tidak sesuai cabang transfer.'],
            ]);
        }

        return DB::transaction(function () use ($user, $transfer, $fromWarehouse) {
            foreach ($transfer->items as $line) {
                $this->stock->mutate(
                    $fromWarehouse,
                    $line->item,
                    'transfer_out',
                    '-'.ltrim((string) $line->qty, '-'),
                    unitCost: $line->unit_cost,
                    reference: $transfer,
                    note: 'Transfer keluar '.$transfer->code,
                    user: $user,
                );
            }

            $transfer->status = 'in_transit';
            $transfer->sent_at = now();
            $transfer->approved_by = $user->id;
            $transfer->save();

            return $transfer->load('items.item', 'fromBranch', 'toBranch');
        });
    }

    /**
     * @param  list<array{stock_transfer_item_id:int, received_qty:numeric}>  $received
     */
    public function receive(User $user, StockTransfer $transfer, Warehouse $toWarehouse, array $received = []): StockTransfer
    {
        $this->ensureStatus($transfer, ['in_transit']);

        if ($toWarehouse->branch_id !== $transfer->to_branch_id) {
            throw ValidationException::withMessages([
                'warehouse_id' => ['Gudang tujuan tidak sesuai cabang transfer.'],
            ]);
        }

        return DB::transaction(function () use ($user, $transfer, $toWarehouse, $received) {
            $transfer->load('items.item');

            foreach ($transfer->items as $line) {
                $entry = collect($received)->firstWhere('stock_transfer_item_id', $line->id);
                $qty = $entry !== null
                    ? (float) $entry['received_qty']
                    : (float) $line->qty - (float) $line->received_qty;

                $remaining = (float) $line->qty - (float) $line->received_qty;

                if ($qty > $remaining + 0.0001) {
                    throw ValidationException::withMessages([
                        'items' => ["Qty diterima melebihi sisa untuk {$line->item?->name}."],
                    ]);
                }

                if ($qty <= 0) {
                    continue;
                }

                $this->stock->mutate(
                    $toWarehouse,
                    $line->item,
                    'transfer_in',
                    $qty,
                    unitCost: $line->unit_cost,
                    reference: $transfer,
                    note: 'Transfer masuk '.$transfer->code,
                    user: $user,
                );

                $line->received_qty = (float) $line->received_qty + $qty;
                $line->save();
            }

            $complete = $transfer->items->every(
                fn ($line) => (float) $line->received_qty + 0.0001 >= (float) $line->qty
            );

            if ($complete) {
                $transfer->status = 'received';
                $transfer->received_at = now();
                $transfer->save();
            }

            return $transfer->load('items.item', 'fromBranch', 'toBranch');
        });
    }

    public function cancel(StockTransfer $transfer): StockTransfer
    {
        $this->ensureStatus($transfer, ['draft']);

        $transfer->status = 'cancelled';
        $transfer->save();

        return $transfer;
    }

    /** @param  list<string>  $allowed */
    private function ensureStatus(StockTransfer $transfer, array $allowed): void
    {
        if (! in_array($transfer->status, $allowed, true)) {
            throw ValidationException::withMessages([
                'status' => ["Transfer berstatus {$transfer->status} tidak dapat diproses."],
            ]);
        }
    }

    private function nextCode(): string
    {
        $prefix = 'TRF-'.now()->format('Ymd').'-';
        $count = StockTransfer::query()->where('code', 'like', $prefix.'%')->count();

        return $prefix.str_pad((string) ($count + 1), 4, '0', STR_PAD_LEFT);
    }
}
