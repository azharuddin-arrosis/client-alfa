<?php

namespace App\Modules\Inventory\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Models\StaffMeal;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StaffMealController extends Controller
{
    public function __construct(private readonly StockService $stock)
    {
    }

    public function index(Request $request)
    {
        abort_unless($request->user()->can('stock.waste'), 403);

        $perPage = min(100, max(1, $request->integer('per_page', 20)));

        $meals = StaffMeal::query()
            ->with(['item:id,code,name,base_uom', 'user:id,name'])
            ->when($request->integer('inventory_item_id'), fn ($query, $id) => $query->where('inventory_item_id', $id))
            ->when($request->date('date_from'), fn ($query, $date) => $query->whereDate('created_at', '>=', $date))
            ->when($request->date('date_to'), fn ($query, $date) => $query->whereDate('created_at', '<=', $date))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        return response()->json([
            'data' => collect($meals->items())->map(fn (StaffMeal $meal) => $this->serialize($meal))->all(),
            'meta' => [
                'current_page' => $meals->currentPage(),
                'per_page' => $meals->perPage(),
                'last_page' => $meals->lastPage(),
                'total' => $meals->total(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('stock.waste'), 403);

        $data = $request->validate([
            'inventory_item_id' => ['required', 'integer', 'exists:inventory_items,id'],
            'warehouse_id' => ['nullable', 'integer', 'exists:warehouses,id'],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'qty' => ['required', 'numeric', 'gt:0'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $item = InventoryItem::findOrFail($data['inventory_item_id']);
        $warehouse = $this->resolveWarehouse($request, $data['warehouse_id'] ?? null);

        $meal = DB::transaction(function () use ($request, $data, $item, $warehouse) {
            $this->stock->mutate(
                $warehouse,
                $item,
                'staff_meal_out',
                '-'.ltrim((string) $data['qty'], '-'),
                unitCost: $item->average_cost,
                note: $data['note'] ?? 'Makan karyawan',
                user: $request->user(),
            );

            return StaffMeal::create([
                'branch_id' => $warehouse->branch_id,
                'user_id' => $data['user_id'] ?? $request->user()->id,
                'inventory_item_id' => $item->id,
                'qty' => bcadd((string) $data['qty'], '0', 3),
                'unit_cost' => $item->average_cost,
                'note' => $data['note'] ?? null,
            ]);
        });

        return response()->json(['data' => $this->serialize($meal->load(['item', 'user']))], 201);
    }

    private function resolveWarehouse(Request $request, ?int $warehouseId): Warehouse
    {
        if ($warehouseId) {
            return Warehouse::findOrFail($warehouseId);
        }

        // Gudang aktif pertama pada cabang user; cabang lain hanya bisa lewat warehouse_id.
        $warehouse = Warehouse::query()
            ->where('is_active', true)
            ->when($request->user()->branch_id, fn ($query, $id) => $query->where('branch_id', $id))
            ->orderBy('id')
            ->first();

        abort_if($warehouse === null, 422, 'Tidak ada gudang aktif untuk cabang ini.');

        return $warehouse;
    }

    private function serialize(StaffMeal $meal): array
    {
        return [
            'id' => $meal->id,
            'branch_id' => $meal->branch_id,
            'inventory_item_id' => $meal->inventory_item_id,
            'qty' => (float) $meal->qty,
            'unit_cost' => (int) $meal->unit_cost,
            'value' => (int) round((float) $meal->qty * (int) $meal->unit_cost),
            'note' => $meal->note,
            'item' => $meal->item ? [
                'id' => $meal->item->id,
                'code' => $meal->item->code,
                'name' => $meal->item->name,
                'base_uom' => $meal->item->base_uom,
            ] : null,
            'user' => $meal->user ? ['id' => $meal->user->id, 'name' => $meal->user->name] : null,
            'created_at' => $meal->created_at?->toIso8601String(),
        ];
    }
}
