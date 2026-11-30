<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Pos\Models\OrderEvent;
use App\Modules\Pos\Models\OrderItem;
use App\Modules\Pos\Services\KitchenService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Papan "Siap diantar" untuk pramusaji/ekspedisi.
 * Item yang sudah `ready` di dapur/bar muncul di sini sampai ditandai `served`.
 */
class ServiceController extends Controller
{
    public function __construct(private readonly KitchenService $kitchen)
    {
    }

    public function ready(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('order.read'), 403);

        $branchId = $request->integer('branch_id') ?: $request->user()->branch_id;
        $branchId = $branchId !== null ? (int) $branchId : null;

        abort_unless(BranchScope::canAccessBranch($request->user(), $branchId), 403);

        $items = OrderItem::query()
            ->with(['order:id,code,type,table_id,status', 'order.table:id,code,area'])
            ->where('kitchen_status', 'ready')
            ->whereHas('order', function ($query) use ($branchId) {
                $query->whereIn('status', ['open', 'paid'])
                    ->when($branchId, fn ($inner, $id) => $inner->where('branch_id', $id));
            })
            ->orderBy('ready_at')
            ->get()
            ->map(fn (OrderItem $item) => [
                'id' => $item->id,
                'name' => $item->name,
                'qty' => $item->qty,
                'note' => $item->note,
                'station' => $item->station ?: 'kitchen',
                'ready_at' => $item->ready_at?->toIso8601String(),
                'waiting_seconds' => $item->ready_at ? max(0, (int) $item->ready_at->diffInSeconds(now())) : 0,
                'order' => [
                    'id' => $item->order?->id,
                    'code' => $item->order?->code,
                    'type' => $item->order?->type,
                    'status' => $item->order?->status,
                    'table' => $item->order?->table?->code,
                    'area' => $item->order?->table?->area,
                ],
            ])
            ->values();

        return response()->json([
            'data' => $items,
            'meta' => [
                'branch_id' => $branchId,
                'total' => $items->count(),
                'generated_at' => now()->toIso8601String(),
            ],
        ]);
    }

    /**
     * Pramusaji menandai item sudah diantar ke meja.
     */
    public function served(Request $request, OrderItem $orderItem): JsonResponse
    {
        abort_unless($request->user()->can('order.create'), 403);
        abort_unless(
            BranchScope::canAccessBranch($request->user(), $orderItem->order?->branch_id),
            403,
        );

        $orderItem->update([
            'kitchen_status' => 'served',
            'served_by' => $request->user()->id,
        ]);

        OrderEvent::create([
            'order_id' => $orderItem->order_id,
            'type' => 'served',
            'payload' => [
                'item_id' => $orderItem->id,
                'name' => $orderItem->name,
                'station' => $orderItem->station,
                'served_by' => $request->user()->name,
            ],
            'user_id' => $request->user()->id,
            'created_at' => now(),
        ]);

        return response()->json([
            'data' => [
                'id' => $orderItem->id,
                'name' => $orderItem->name,
                'kitchen_status' => $orderItem->kitchen_status,
                'served_by' => $request->user()->name,
                'served_at' => $orderItem->updated_at?->toIso8601String(),
            ],
        ]);
    }

    /**
     * Riwayat item yang sudah diantar hari ini (untuk tahu siapa yang mengantar).
     */
    public function history(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('order.read'), 403);

        $branchId = $request->integer('branch_id') ?: $request->user()->branch_id;
        $date = $request->date('date') ?? now();

        $rows = OrderItem::query()
            ->with(['order:id,code,table_id', 'order.table:id,code', 'servedBy:id,name'])
            ->where('kitchen_status', 'served')
            ->whereDate('updated_at', $date)
            ->whereHas('order', function ($query) use ($branchId) {
                $query->when($branchId, fn ($inner, $id) => $inner->where('branch_id', $id));
            })
            ->orderByDesc('updated_at')
            ->limit(200)
            ->get()
            ->map(fn (OrderItem $item) => [
                'id' => $item->id,
                'name' => $item->name,
                'qty' => $item->qty,
                'served_at' => $item->updated_at?->toIso8601String(),
                'served_by' => $item->servedBy?->name ?? 'Tidak tercatat',
                'order_code' => $item->order?->code,
                'table' => $item->order?->table?->code,
            ])
            ->values();

        return response()->json([
            'data' => $rows,
            'meta' => [
                'date' => $date->toDateString(),
                'total' => $rows->count(),
                'by_waiter' => $rows->groupBy('served_by')->map->count(),
            ],
        ]);
    }
}
