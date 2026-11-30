<?php

namespace App\Modules\Pos\Services;

use App\Modules\Pos\Models\Order;
use App\Modules\Pos\Models\OrderItem;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * Kitchen Display System (KDS).
 *
 * Status lifecycle per item: queued -> cooking -> ready -> served.
 * Outlet stasiun: item dari kategori "Minuman"/"Kopi" masuk bar, sisanya kitchen.
 * `orders`/`order_items` dibaca apa adanya (tidak ada tabel baru selain kolom KDS).
 */
class KitchenService
{
    public const FLOW = [
        'queued' => 'cooking',
        'cooking' => 'ready',
        'ready' => 'served',
    ];

    public const ACTIVE = ['queued', 'cooking'];

    public const STATUSES = ['queued', 'cooking', 'ready', 'served'];

    private const BAR_KEYWORDS = ['minuman', 'kopi', 'coffee', 'drink', 'beverage'];

    /**
     * Daftar order yang masih punya item di dapur/bar, dikelompokkan per order.
     *
     * @return array{data: list<array<string, mixed>>, meta: array<string, mixed>}
     */
    public function queue(?int $branchId): array
    {
        $orders = Order::query()
            ->with([
                'table:id,code,area',
                'items' => fn ($query) => $query
                    ->whereIn('kitchen_status', self::ACTIVE)
                    ->orderBy('id'),
            ])
            ->whereIn('status', ['open', 'paid'])
            ->when($branchId, fn ($query, $id) => $query->where('branch_id', $id))
            ->whereHas('items', fn ($query) => $query->whereIn('kitchen_status', self::ACTIVE))
            ->orderBy('created_at')
            ->get();

        $data = $orders->map(fn (Order $order) => $this->orderPayload($order))->values()->all();

        return [
            'data' => $data,
            'meta' => [
                'branch_id' => $branchId,
                'total_orders' => count($data),
                'total_items' => (int) Collection::make($data)->sum(fn (array $row) => count($row['items'])),
                'generated_at' => now()->toIso8601String(),
            ],
        ];
    }

    /**
     * Pindahkan status item satu langkah (queued->cooking->ready->served).
     */
    public function advance(OrderItem $item, string $status): OrderItem
    {
        if (! in_array($status, self::STATUSES, true)) {
            throw ValidationException::withMessages([
                'status' => ['Status dapur tidak dikenal.'],
            ]);
        }

        $current = $item->kitchen_status ?: 'queued';

        // Idempoten: kirim ulang status yang sama tidak error, tidak dobel timestamp.
        if ($current === $status) {
            return $item;
        }

        if ((self::FLOW[$current] ?? null) !== $status) {
            throw ValidationException::withMessages([
                'status' => ["Tidak bisa pindah dari {$current} ke {$status}."],
            ]);
        }

        // Stasiun ditentukan saat advance pertama (item masih queued).
        if ($current === 'queued') {
            $item->station = $this->stationFor($item);
        }

        if ($status === 'cooking' && $item->started_at === null) {
            $item->started_at = now();
        }

        if ($status === 'ready' && $item->ready_at === null) {
            $item->ready_at = now();
        }

        $item->kitchen_status = $status;
        $item->save();

        // Jejak untuk laporan service level & notifikasi pramusaji.
        \App\Modules\Pos\Models\OrderEvent::create([
            'order_id' => $item->order_id,
            'type' => $status,
            'payload' => [
                'item_id' => $item->id,
                'name' => $item->name,
                'station' => $item->station,
            ],
            'user_id' => auth()->id(),
            'created_at' => now(),
        ]);

        return $item;
    }

    public function stationFor(OrderItem $item): string
    {
        $item->loadMissing('menuItem.category');

        $name = mb_strtolower((string) $item->menuItem?->category?->name);

        foreach (self::BAR_KEYWORDS as $keyword) {
            if ($name !== '' && str_contains($name, $keyword)) {
                return 'bar';
            }
        }

        return 'kitchen';
    }

    /**
     * @return array<string, mixed>
     */
    public function orderPayload(Order $order): array
    {
        $enteredAt = $order->created_at;

        return [
            'order_id' => $order->id,
            'code' => $order->code,
            'type' => $order->type,
            'status' => $order->status,
            'guest_count' => $order->guest_count,
            'table' => $order->table ? [
                'id' => $order->table->id,
                'code' => $order->table->code,
                'area' => $order->table->area,
            ] : null,
            'ordered_at' => $enteredAt?->toIso8601String(),
            'aging_seconds' => $enteredAt ? max(0, (int) $enteredAt->diffInSeconds(now())) : 0,
            'items' => $order->items->map(fn (OrderItem $item) => $this->itemPayload($item))->values()->all(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function itemPayload(OrderItem $item): array
    {
        $since = $item->started_at ?? $item->created_at;

        return [
            'id' => $item->id,
            'menu_item_id' => $item->menu_item_id,
            'name' => $item->name,
            'qty' => $item->qty,
            'note' => $item->note,
            'station' => $item->station ?: $this->stationFor($item),
            'kitchen_status' => $item->kitchen_status ?: 'queued',
            'next_status' => self::FLOW[$item->kitchen_status ?: 'queued'] ?? null,
            'ordered_at' => $item->created_at?->toIso8601String(),
            'started_at' => $item->started_at?->toIso8601String(),
            'ready_at' => $item->ready_at?->toIso8601String(),
            'timer_seconds' => $since ? max(0, (int) $since->diffInSeconds(now())) : 0,
        ];
    }
}
