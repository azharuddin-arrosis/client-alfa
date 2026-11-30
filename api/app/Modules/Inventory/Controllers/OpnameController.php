<?php

namespace App\Modules\Inventory\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Models\StockOpname;
use App\Modules\Inventory\Models\StockOpnameItem;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class OpnameController extends Controller
{
    private const SCALE = 3;

    public function __construct(private readonly StockService $stock)
    {
    }

    public function index(Request $request)
    {
        abort_unless($request->user()->can('stock.opname'), 403);

        $perPage = min(100, max(1, $request->integer('per_page', 20)));

        $opnames = StockOpname::query()
            ->with(['warehouse:id,code,name', 'branch:id,code,name', 'countedBy:id,name', 'approvedBy:id,name'])
            ->withCount('items')
            ->addSelect([
                'variance_value' => StockOpnameItem::selectRaw('COALESCE(SUM(difference * unit_cost), 0)')
                    ->whereColumn('opname_id', 'stock_opnames.id'),
                'variance_qty' => StockOpnameItem::selectRaw('COALESCE(SUM(difference), 0)')
                    ->whereColumn('opname_id', 'stock_opnames.id'),
            ])
            ->when($request->integer('warehouse_id'), fn ($query, $id) => $query->where('warehouse_id', $id))
            ->when($request->string('status')->toString(), fn ($query, $status) => $query->where('status', $status))
            ->when($request->string('q')->toString(), fn ($query, $q) => $query->whereLike('code', "%{$q}%", caseSensitive: false))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        return response()->json([
            'data' => collect($opnames->items())->map(fn (StockOpname $opname) => $this->serializeOpname($opname))->all(),
            'meta' => [
                'current_page' => $opnames->currentPage(),
                'per_page' => $opnames->perPage(),
                'last_page' => $opnames->lastPage(),
                'total' => $opnames->total(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('stock.opname'), 403);

        $data = $request->validate([
            'warehouse_id' => ['required', 'integer', 'exists:warehouses,id'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $warehouse = Warehouse::findOrFail($data['warehouse_id']);

        $opname = StockOpname::create([
            'branch_id' => $warehouse->branch_id,
            'warehouse_id' => $warehouse->id,
            'code' => $this->generateCode($warehouse),
            'status' => 'draft',
            'counted_by' => $request->user()->id,
            'note' => $data['note'] ?? null,
        ]);

        return response()->json(['data' => $this->serializeOpname($opname->fresh(['warehouse', 'branch']))], 201);
    }

    public function show(Request $request, StockOpname $opname)
    {
        abort_unless($request->user()->can('stock.opname'), 403);

        $opname->load(['warehouse:id,code,name', 'branch:id,code,name', 'countedBy:id,name', 'approvedBy:id,name', 'items.item']);

        return response()->json([
            'data' => $this->serializeOpname($opname) + [
                'items' => $opname->items->map(fn (StockOpnameItem $item) => $this->serializeItem($item))->all(),
            ],
        ]);
    }

    public function update(Request $request, StockOpname $opname)
    {
        abort_unless($request->user()->can('stock.opname'), 403);

        if (! in_array($opname->status, ['draft', 'counting'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Opname yang sudah diajukan tidak bisa diubah.'],
            ]);
        }

        $data = $request->validate([
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $opname->update(['note' => $data['note'] ?? null]);

        return response()->json(['data' => $this->serializeOpname($opname->fresh(['warehouse', 'branch']))]);
    }

    public function storeItems(Request $request, StockOpname $opname): JsonResponse
    {
        abort_unless($request->user()->can('stock.opname'), 403);

        if (! in_array($opname->status, ['draft', 'counting'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Opname yang sudah diajukan tidak bisa diisi.'],
            ]);
        }

        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.inventory_item_id' => ['required', 'integer', 'exists:inventory_items,id'],
            'items.*.counted_qty' => ['required', 'numeric', 'gte:0'],
            'items.*.note' => ['nullable', 'string', 'max:255'],
        ]);

        $warehouse = Warehouse::findOrFail($opname->warehouse_id);

        DB::transaction(function () use ($opname, $warehouse, $data) {
            foreach ($data['items'] as $row) {
                $item = InventoryItem::findOrFail($row['inventory_item_id']);
                $systemQty = $this->stock->currentQty($warehouse, $item);
                $counted = bcadd((string) $row['counted_qty'], '0', self::SCALE);

                StockOpnameItem::updateOrCreate(
                    ['opname_id' => $opname->id, 'inventory_item_id' => $item->id],
                    [
                        'system_qty' => $systemQty,
                        'counted_qty' => $counted,
                        'difference' => bcsub($counted, $systemQty, self::SCALE),
                        'unit_cost' => $item->average_cost,
                        'note' => $row['note'] ?? null,
                    ],
                );
            }

            if ($opname->status === 'draft') {
                $opname->update(['status' => 'counting', 'counted_by' => auth()->id()]);
            }
        });

        $opname->load(['warehouse:id,code,name', 'branch:id,code,name', 'items.item']);

        return response()->json([
            'data' => $this->serializeOpname($opname) + [
                'items' => $opname->items->map(fn (StockOpnameItem $item) => $this->serializeItem($item))->all(),
            ],
        ]);
    }

    public function submit(Request $request, StockOpname $opname)
    {
        abort_unless($request->user()->can('stock.opname'), 403);

        if (! in_array($opname->status, ['draft', 'counting', 'submitted'], true)) {
            throw ValidationException::withMessages(['status' => ['Opname ini sudah disetujui.']]);
        }

        if ($opname->items()->count() === 0) {
            throw ValidationException::withMessages([
                'items' => ['Isi minimal satu hasil hitung fisik sebelum mengajukan.'],
            ]);
        }

        $opname->update(['status' => 'submitted']);

        return response()->json(['data' => $this->serializeOpname($opname->fresh(['warehouse', 'branch']))]);
    }

    public function approve(Request $request, StockOpname $opname)
    {
        abort_unless($request->user()->can('stock.opname'), 403);

        if ($opname->status !== 'submitted') {
            throw ValidationException::withMessages([
                'status' => ['Hanya opname berstatus diajukan yang bisa disetujui.'],
            ]);
        }

        $warehouse = Warehouse::findOrFail($opname->warehouse_id);

        DB::transaction(function () use ($request, $opname, $warehouse) {
            $opname->items()->with('item')->get()->each(function (StockOpnameItem $row) use ($request, $opname, $warehouse) {
                if ($row->counted_qty === null) {
                    return;
                }

                $current = $this->stock->currentQty($warehouse, $row->item);
                $delta = bcsub((string) $row->counted_qty, $current, self::SCALE);

                $row->update(['system_qty' => $current, 'difference' => $delta]);

                if (bccomp($delta, '0', self::SCALE) === 0) {
                    return;
                }

                $this->stock->mutate(
                    $warehouse,
                    $row->item,
                    'opname_adjust',
                    $delta,
                    unitCost: $row->unit_cost,
                    reference: $opname,
                    note: "Opname {$opname->code}",
                    user: $request->user(),
                );
            });

            $opname->update([
                'status' => 'approved',
                'approved_by' => $request->user()->id,
                'approved_at' => now(),
            ]);
        });

        return response()->json(['data' => $this->serializeOpname($opname->fresh(['warehouse', 'branch']))]);
    }

    public function variance(Request $request, StockOpname $opname)
    {
        abort_unless($request->user()->can('stock.opname'), 403);

        $opname->load('items.item');

        $rows = $opname->items->map(fn (StockOpnameItem $item) => $this->serializeItem($item))->all();

        $qtyNet = '0';
        $qtyAbs = '0';
        $valueNet = '0';
        $valueAbs = '0';

        foreach ($opname->items as $item) {
            $diff = (string) $item->difference;
            $value = (int) round((float) $diff * (int) $item->unit_cost);
            $qtyNet = bcadd($qtyNet, $diff, self::SCALE);
            $qtyAbs = bcadd($qtyAbs, (string) abs((float) $diff), self::SCALE);
            $valueNet += $value;
            $valueAbs += abs($value);
        }

        return response()->json([
            'data' => [
                'summary' => [
                    'items' => $opname->items->count(),
                    'counted' => $opname->items->whereNotNull('counted_qty')->count(),
                    'qty_net' => $qtyNet,
                    'qty_abs' => $qtyAbs,
                    'value_net' => $valueNet,
                    'value_abs' => $valueAbs,
                ],
                'items' => $rows,
            ],
        ]);
    }

    private function generateCode(Warehouse $warehouse): string
    {
        do {
            $code = 'OPN-'.now()->format('Ymd').'-'.strtoupper(Str::random(4));
        } while (StockOpname::withoutGlobalScopes()->where('code', $code)->exists());

        return $code;
    }

    private function serializeOpname(StockOpname $opname): array
    {
        return [
            'id' => $opname->id,
            'branch_id' => $opname->branch_id,
            'warehouse_id' => $opname->warehouse_id,
            'code' => $opname->code,
            'status' => $opname->status,
            'note' => $opname->note,
            'counted_by' => $opname->counted_by,
            'approved_by' => $opname->approved_by,
            'approved_at' => $opname->approved_at?->toIso8601String(),
            'items_count' => (int) ($opname->items_count ?? 0),
            'variance_value' => (int) round((float) ($opname->variance_value ?? 0)),
            'variance_qty' => (float) ($opname->variance_qty ?? 0),
            'warehouse' => $opname->warehouse ? [
                'id' => $opname->warehouse->id,
                'code' => $opname->warehouse->code,
                'name' => $opname->warehouse->name,
            ] : null,
            'branch' => $opname->relationLoaded('branch') && $opname->branch ? [
                'id' => $opname->branch->id,
                'code' => $opname->branch->code,
                'name' => $opname->branch->name,
            ] : null,
            'counted_by_name' => $opname->relationLoaded('countedBy') ? $opname->countedBy?->name : null,
            'approved_by_name' => $opname->relationLoaded('approvedBy') ? $opname->approvedBy?->name : null,
            'created_at' => $opname->created_at?->toIso8601String(),
        ];
    }

    private function serializeItem(StockOpnameItem $item): array
    {
        return [
            'id' => $item->id,
            'inventory_item_id' => $item->inventory_item_id,
            'system_qty' => (float) $item->system_qty,
            'counted_qty' => $item->counted_qty === null ? null : (float) $item->counted_qty,
            'difference' => (float) $item->difference,
            'unit_cost' => (int) $item->unit_cost,
            'value_difference' => (int) round((float) $item->difference * (int) $item->unit_cost),
            'note' => $item->note,
            'item' => $item->item ? [
                'id' => $item->item->id,
                'code' => $item->item->code,
                'name' => $item->item->name,
                'base_uom' => $item->item->base_uom,
                'average_cost' => (int) $item->item->average_cost,
            ] : null,
        ];
    }
}
