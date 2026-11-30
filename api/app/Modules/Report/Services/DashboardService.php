<?php

namespace App\Modules\Report\Services;

use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Pos\Models\Order;
use App\Modules\Pos\Models\Shift;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Ringkasan dashboard: KPI hari ini/bulan berjalan, performa per cabang,
 * dan daftar hal yang perlu perhatian. Semua angka berasal dari database,
 * bukan data mock.
 */
class DashboardService
{
    /**
     * @return array<string, mixed>
     */
    public function summary(Request $request): array
    {
        $allowed = BranchScope::allowedBranchIds($request->user());
        $requested = $request->integer('branch_id') ?: null;
        $ids = $requested !== null ? [$requested] : $allowed;

        $now = Carbon::now();
        $todayStart = $now->copy()->startOfDay();
        $todayEnd = $now->copy()->endOfDay();
        $mtdStart = $now->copy()->startOfMonth();
        $yesterdayStart = $todayStart->copy()->subDay();
        $yesterdayEnd = $todayStart->copy()->subSecond();

        $today = $this->totals($ids, $todayStart, $todayEnd);
        $yesterday = $this->totals($ids, $yesterdayStart, $yesterdayEnd);
        $mtd = $this->totals($ids, $mtdStart, $todayEnd);

        $growth = $yesterday['gross'] > 0
            ? round((($today['gross'] - $yesterday['gross']) / $yesterday['gross']) * 100, 1)
            : null;

        $branches = $this->branches($ids, $todayStart, $todayEnd, $mtdStart, $todayEnd);

        return [
            'kpis' => [
                'revenue_today' => $today['gross'],
                'orders_today' => $today['orders'],
                'revenue_mtd' => $mtd['gross'],
                'orders_mtd' => $mtd['orders'],
                'aov_today' => $today['orders'] > 0 ? (int) round($today['gross'] / $today['orders']) : 0,
                'growth_pct' => $growth,
                'void_today' => $this->voidCount($ids, $todayStart, $todayEnd),
                'open_tables' => $this->openTables($ids),
                'active_branches' => count($branches),
                'discount_mtd' => $mtd['discount'],
            ],
            'branches' => $branches,
            'alerts' => $this->alerts($ids),
            'updated_at' => $now->toIso8601String(),
        ];
    }

    /**
     * @param  list<int>|null  $ids
     * @return array{gross:int,orders:int,discount:int}
     */
    private function totals(?array $ids, Carbon $from, Carbon $to): array
    {
        $row = Order::query()
            ->where('status', 'paid')
            ->whereBetween('paid_at', [$from, $to])
            ->when($ids !== null, fn ($query) => $query->whereIn('branch_id', $ids))
            ->selectRaw('count(*) as orders, coalesce(sum(grand_total), 0) as gross, coalesce(sum(discount_total), 0) as discount')
            ->first();

        return [
            'gross' => (int) ($row->gross ?? 0),
            'orders' => (int) ($row->orders ?? 0),
            'discount' => (int) ($row->discount ?? 0),
        ];
    }

    /**
     * @param  list<int>|null  $ids
     */
    private function voidCount(?array $ids, Carbon $from, Carbon $to): int
    {
        return Order::query()
            ->where('status', 'void')
            ->whereBetween('voided_at', [$from, $to])
            ->when($ids !== null, fn ($query) => $query->whereIn('branch_id', $ids))
            ->count();
    }

    /**
     * @param  list<int>|null  $ids
     */
    private function openTables(?array $ids): int
    {
        return DB::table('dining_tables')
            ->whereIn('status', ['occupied', 'bill_printed'])
            ->when($ids !== null, fn ($query) => $query->whereIn('branch_id', $ids))
            ->count();
    }

    /**
     * @param  list<int>|null  $ids
     * @return list<array<string, mixed>>
     */
    private function branches(?array $ids, Carbon $todayStart, Carbon $todayEnd, Carbon $mtdStart, Carbon $mtdEnd): array
    {
        $branches = Branch::withoutGlobalScopes()
            ->when($ids !== null, fn ($query) => $query->whereIn('id', $ids))
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'code', 'name', 'area', 'is_active']);

        if ($branches->isEmpty()) {
            return [];
        }

        $branchIds = $branches->pluck('id')->all();

        $today = $this->groupByBranch($branchIds, $todayStart, $todayEnd);
        $mtd = $this->groupByBranch($branchIds, $mtdStart, $mtdEnd);

        $managers = User::query()
            ->whereIn('branch_id', $branchIds)
            ->whereHas('roles', fn ($query) => $query->where('name', 'branch_manager'))
            ->get(['id', 'name', 'branch_id'])
            ->keyBy('branch_id');

        return $branches->map(fn (Branch $branch) => [
            'id' => $branch->id,
            'code' => $branch->code,
            'name' => $branch->name,
            'area' => $branch->area,
            'manager' => $managers->get($branch->id)?->name,
            'orders_today' => $today[$branch->id]['orders'] ?? 0,
            'revenue_today' => $today[$branch->id]['gross'] ?? 0,
            'revenue_mtd' => $mtd[$branch->id]['gross'] ?? 0,
            'orders_mtd' => $mtd[$branch->id]['orders'] ?? 0,
        ])->values()->all();
    }

    /**
     * @param  list<int>  $branchIds
     * @return array<int, array{gross:int,orders:int}>
     */
    private function groupByBranch(array $branchIds, Carbon $from, Carbon $to): array
    {
        return Order::query()
            ->where('status', 'paid')
            ->whereBetween('paid_at', [$from, $to])
            ->whereIn('branch_id', $branchIds)
            ->selectRaw('branch_id, count(*) as orders, coalesce(sum(grand_total), 0) as gross')
            ->groupBy('branch_id')
            ->get()
            ->mapWithKeys(fn ($row) => [
                (int) $row->branch_id => ['orders' => (int) $row->orders, 'gross' => (int) $row->gross],
            ])
            ->all();
    }

    /**
     * "Perlu perhatian" — semuanya dihitung dari data nyata.
     *
     * @param  list<int>|null  $ids
     * @return list<array<string, mixed>>
     */
    private function alerts(?array $ids): array
    {
        $po = DB::table('purchase_orders')
            ->whereIn('status', ['submitted', 'approved'])
            ->when($ids !== null, fn ($query) => $query->whereIn('branch_id', $ids))
            ->selectRaw('count(*) as total, coalesce(sum(total), 0) as amount')
            ->first();

        $variance = DB::table('stock_opname_items')
            ->join('stock_opnames', 'stock_opnames.id', '=', 'stock_opname_items.opname_id')
            ->where('stock_opnames.status', 'approved')
            ->whereBetween('stock_opnames.approved_at', [Carbon::now()->startOfMonth(), Carbon::now()])
            ->when($ids !== null, fn ($query) => $query->whereIn('stock_opnames.branch_id', $ids))
            ->get(['stock_opname_items.difference', 'stock_opname_items.unit_cost']);

        $varianceAmount = (int) $variance->sum(fn ($row) => abs((float) $row->difference) * (int) $row->unit_cost);

        $lowStock = DB::table('stock_levels')
            ->join('inventory_items', 'inventory_items.id', '=', 'stock_levels.item_id')
            ->join('warehouses', 'warehouses.id', '=', 'stock_levels.warehouse_id')
            ->whereColumn('stock_levels.qty', '<', 'inventory_items.min_stock')
            ->where('inventory_items.is_active', true)
            ->when($ids !== null, fn ($query) => $query->whereIn('warehouses.branch_id', $ids))
            ->count();

        $shifts = Shift::query()
            ->whereNotNull('closed_at')
            ->whereBetween('closed_at', [Carbon::now()->startOfDay(), Carbon::now()->endOfDay()])
            ->when($ids !== null, fn ($query) => $query->whereIn('branch_id', $ids))
            ->get(['difference']);

        return [
            [
                'key' => 'po_pending',
                'label' => 'Persetujuan PO',
                'detail' => sprintf('%d dokumen menunggu persetujuan', (int) ($po->total ?? 0)),
                'count' => (int) ($po->total ?? 0),
                'amount' => (int) ($po->amount ?? 0),
                'tone' => 'warn',
            ],
            [
                'key' => 'opname_variance',
                'label' => 'Selisih opname',
                'detail' => sprintf('%d item selisih pada opname bulan ini', $variance->count()),
                'count' => $variance->count(),
                'amount' => $varianceAmount,
                'tone' => 'danger',
            ],
            [
                'key' => 'low_stock',
                'label' => 'Stok kritis',
                'detail' => sprintf('%d item di bawah stok minimum', $lowStock),
                'count' => $lowStock,
                'amount' => 0,
                'tone' => 'warn',
            ],
            [
                'key' => 'shift_difference',
                'label' => 'Selisih kas shift',
                'detail' => sprintf(
                    '%d shift ditutup hari ini · %d dengan selisih',
                    $shifts->count(),
                    $shifts->filter(fn ($row) => (int) $row->difference !== 0)->count(),
                ),
                'count' => $shifts->count(),
                'amount' => 0,
                'tone' => 'info',
            ],
        ];
    }
}
