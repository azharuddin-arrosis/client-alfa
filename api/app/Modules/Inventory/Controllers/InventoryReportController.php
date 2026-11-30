<?php

namespace App\Modules\Inventory\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Models\StockLevel;
use App\Modules\Inventory\Models\StockMutation;
use App\Modules\Inventory\Models\StockOpname;
use App\Modules\Inventory\Models\StockOpnameItem;
use Illuminate\Http\Request;

class InventoryReportController extends Controller
{
    public function valuation(Request $request)
    {
        abort_unless($request->user()->can('report.inventory'), 403);

        $branchId = $request->integer('branch_id') ?: null;

        $levels = StockLevel::query()
            ->with(['item:id,code,name,base_uom,average_cost', 'warehouse:id,branch_id,code,name'])
            ->whereHas('warehouse', fn ($query) => $query->when($branchId, fn ($inner, $id) => $inner->where('branch_id', $id)))
            ->orderBy('warehouse_id')
            ->orderBy('item_id')
            ->get();

        $rows = $levels->map(function (StockLevel $level) {
            $qty = (float) $level->qty;
            $cost = (int) ($level->item?->average_cost ?? 0);

            return [
                'warehouse_id' => $level->warehouse_id,
                'warehouse' => $level->warehouse?->name,
                'warehouse_code' => $level->warehouse?->code,
                'item_id' => $level->item_id,
                'code' => $level->item?->code,
                'name' => $level->item?->name,
                'base_uom' => $level->item?->base_uom,
                'qty' => $qty,
                'average_cost' => $cost,
                'value' => (int) round($qty * $cost),
            ];
        })->all();

        return response()->json([
            'data' => $rows,
            'meta' => [
                'total_value' => array_sum(array_column($rows, 'value')),
                'total_items' => count($rows),
            ],
        ]);
    }

    public function lowStock(Request $request)
    {
        abort_unless($request->user()->can('report.inventory'), 403);

        $branchId = $request->integer('branch_id') ?: null;

        $levels = StockLevel::query()
            ->with(['item:id,code,name,base_uom,average_cost,min_stock', 'warehouse:id,branch_id,code,name'])
            ->whereHas('warehouse', fn ($query) => $query->when($branchId, fn ($inner, $id) => $inner->where('branch_id', $id)))
            ->whereHas('item', fn ($query) => $query
                ->where('is_active', true)
                ->whereColumn('inventory_items.min_stock', '>', 'stock_levels.qty'))
            ->orderBy('warehouse_id')
            ->orderBy('item_id')
            ->get();

        $rows = $levels->map(function (StockLevel $level) {
            $qty = (float) $level->qty;
            $min = (float) ($level->item?->min_stock ?? 0);

            return [
                'warehouse_id' => $level->warehouse_id,
                'warehouse' => $level->warehouse?->name,
                'warehouse_code' => $level->warehouse?->code,
                'item_id' => $level->item_id,
                'code' => $level->item?->code,
                'name' => $level->item?->name,
                'base_uom' => $level->item?->base_uom,
                'qty' => $qty,
                'min_stock' => $min,
                'deficit' => round($min - $qty, 3),
            ];
        })->all();

        return response()->json([
            'data' => $rows,
            'meta' => ['total_items' => count($rows)],
        ]);
    }

    public function mutations(Request $request)
    {
        abort_unless($request->user()->can('report.inventory'), 403);

        $branchId = $request->integer('branch_id') ?: null;
        $dateFrom = $request->date('date_from');
        $dateTo = $request->date('date_to');
        $type = $request->string('type')->toString();

        $rows = StockMutation::query()
            ->whereHas('warehouse', fn ($query) => $query->when($branchId, fn ($inner, $id) => $inner->where('branch_id', $id)))
            ->when($type, fn ($query, $value) => $query->where('type', $value))
            ->when($dateFrom, fn ($query, $date) => $query->whereDate('occurred_at', '>=', $date))
            ->when($dateTo, fn ($query, $date) => $query->whereDate('occurred_at', '<=', $date))
            ->selectRaw('type, COUNT(*) as count, SUM(qty) as qty_net, SUM(ABS(qty)) as qty_abs, SUM(ABS(qty) * unit_cost) as value')
            ->groupBy('type')
            ->orderBy('type')
            ->get()
            ->map(fn ($row) => [
                'type' => $row->type,
                'count' => (int) $row->count,
                'qty_net' => (float) $row->qty_net,
                'qty_abs' => (float) $row->qty_abs,
                'value' => (int) round((float) $row->value),
            ])->all();

        return response()->json([
            'data' => $rows,
            'meta' => [
                'qty_abs' => array_sum(array_column($rows, 'qty_abs')),
                'value' => array_sum(array_column($rows, 'value')),
            ],
        ]);
    }

    public function variance(Request $request)
    {
        abort_unless($request->user()->can('report.inventory'), 403);

        $dateFrom = $request->date('date_from');
        $dateTo = $request->date('date_to');

        $opnames = StockOpname::query()
            ->with('warehouse:id,code,name')
            ->withCount('items')
            ->addSelect([
                'variance_value' => StockOpnameItem::selectRaw('COALESCE(SUM(difference * unit_cost), 0)')
                    ->whereColumn('opname_id', 'stock_opnames.id'),
                'variance_qty' => StockOpnameItem::selectRaw('COALESCE(SUM(difference), 0)')
                    ->whereColumn('opname_id', 'stock_opnames.id'),
            ])
            ->where('status', 'approved')
            ->when($dateFrom, fn ($query, $date) => $query->whereDate('approved_at', '>=', $date))
            ->when($dateTo, fn ($query, $date) => $query->whereDate('approved_at', '<=', $date))
            ->orderByDesc('approved_at')
            ->orderByDesc('id')
            ->get();

        $rows = $opnames->map(fn (StockOpname $opname) => [
            'id' => $opname->id,
            'code' => $opname->code,
            'warehouse' => $opname->warehouse?->name,
            'items_count' => (int) $opname->items_count,
            'variance_qty' => (float) $opname->variance_qty,
            'variance_value' => (int) round((float) $opname->variance_value),
            'approved_at' => $opname->approved_at?->toIso8601String(),
        ])->all();

        return response()->json([
            'data' => $rows,
            'meta' => [
                'total' => count($rows),
                'variance_value' => array_sum(array_column($rows, 'variance_value')),
            ],
        ]);
    }
}
