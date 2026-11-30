<?php

namespace App\Modules\Inventory\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Models\StockLevel;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Resources\StockLevelResource;
use App\Modules\Inventory\Resources\StockMutationResource;
use App\Modules\Inventory\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StockController extends Controller
{
    public function __construct(private readonly StockService $stock)
    {
    }

    /**
     * Stok per item pada gudang. Filter opsional warehouse_id & q.
     */
    public function index(Request $request)
    {
        abort_unless($request->user()->can('stock.read'), 403);

        $levels = StockLevel::query()
            ->with('item', 'warehouse')
            ->whereHas('warehouse', fn ($query) => $query->when(
                $request->integer('warehouse_id'),
                fn ($inner, $id) => $inner->where('id', $id)
            ))
            ->when($request->string('q')->toString(), fn ($query, $q) => $query->whereHas(
                'item',
                fn ($inner) => $inner->whereLike('name', "%{$q}%", caseSensitive: false)
                    ->orWhereLike('code', "%{$q}%", caseSensitive: false)
            ))
            ->when($request->has('low_stock'), function ($query) use ($request) {
                $only = $request->boolean('low_stock');
                $query->whereHas('item', function ($inner) use ($only) {
                    $only
                        ? $inner->whereColumn('inventory_items.min_stock', '>=', 'stock_levels.qty')
                        : $inner->whereColumn('inventory_items.min_stock', '<', 'stock_levels.qty');
                });
            })
            ->orderBy('warehouse_id')
            ->orderBy('item_id')
            ->get();

        return StockLevelResource::collection($levels);
    }

    public function adjust(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('stock.adjust'), 403);

        $data = $request->validate([
            'warehouse_id' => ['required', 'integer', 'exists:warehouses,id'],
            'item_id' => ['required', 'integer', 'exists:inventory_items,id'],
            'qty' => ['required', 'numeric', 'gte:0'], // qty akhir (absolut), bukan delta
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $warehouse = Warehouse::findOrFail($data['warehouse_id']);
        $item = InventoryItem::findOrFail($data['item_id']);

        $current = (float) (\App\Modules\Inventory\Models\StockLevel::query()
            ->where('warehouse_id', $warehouse->id)
            ->where('item_id', $item->id)
            ->value('qty') ?? 0);

        $delta = (float) $data['qty'] - $current;

        if (abs($delta) < 0.001) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'qty' => ['Qty sama dengan stok saat ini, tidak ada perubahan.'],
            ]);
        }

        $mutation = $this->stock->mutate(
            $warehouse,
            $item,
            'adjust',
            $delta,
            unitCost: $item->average_cost,
            note: $data['note'] ?? null,
            user: $request->user(),
        );

        return (new StockMutationResource($mutation))->response()->setStatusCode(201);
    }

    public function waste(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('stock.waste'), 403);

        $data = $request->validate([
            'warehouse_id' => ['required', 'integer', 'exists:warehouses,id'],
            'item_id' => ['required', 'integer', 'exists:inventory_items,id'],
            'qty' => ['required', 'numeric', 'gte:0'], // qty akhir (absolut), bukan delta
            'reason_code' => ['required', 'string', 'max:40'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $warehouse = Warehouse::findOrFail($data['warehouse_id']);
        $item = InventoryItem::findOrFail($data['item_id']);

        $note = trim(($data['reason_code'] ?? '').' '.($data['note'] ?? ''));

        $mutation = $this->stock->mutate(
            $warehouse,
            $item,
            'waste_out',
            '-'.ltrim((string) $data['qty'], '-'),
            unitCost: $item->average_cost,
            note: $note !== '' ? $note : null,
            user: $request->user(),
        );

        return (new StockMutationResource($mutation))->response()->setStatusCode(201);
    }
}
