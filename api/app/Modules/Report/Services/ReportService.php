<?php

namespace App\Modules\Report\Services;

use App\Modules\Branch\Support\BranchScope;
use App\Modules\Pos\Models\Order;
use App\Modules\Pos\Models\Shift;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class ReportService
{
    /**
     * Rentang tanggal default: 30 hari terakhir sampai hari ini.
     *
     * @return array{0: Carbon, 1: Carbon}
     */
    private function range(Request $request): array
    {
        $from = ($request->date('date_from') ?? now()->subDays(29))->copy()->startOfDay();
        $to = ($request->date('date_to') ?? now())->copy()->endOfDay();

        return [$from, $to];
    }

    /**
     * Branch ids yang boleh diakses. `null` berarti semua cabang.
     *
     * @return list<int>|null
     */
    private function branchIds(Request $request): ?array
    {
        $allowed = BranchScope::allowedBranchIds($request->user());
        $requested = $request->integer('branch_id') ?: null;

        if ($requested !== null) {
            abort_unless($allowed === null || in_array($requested, $allowed, true), 403);

            return [$requested];
        }

        return $allowed;
    }

    private function paidOrders(Request $request): Builder
    {
        [$from, $to] = $this->range($request);

        return Order::query()
            ->where('status', 'paid')
            ->whereBetween('paid_at', [$from, $to])
            ->when($this->branchIds($request), fn ($q, $ids) => $q->whereIn('branch_id', $ids));
    }

    public function sales(Request $request): array
    {
        [$from, $to] = $this->range($request);
        $ids = $this->branchIds($request);

        $summary = $this->paidOrders($request)
            ->selectRaw('count(*) as orders, coalesce(sum(grand_total), 0) as gross, coalesce(sum(discount_total), 0) as discount')
            ->first();

        $orders = (int) ($summary->orders ?? 0);
        $gross = (int) ($summary->gross ?? 0);

        $payments = DB::table('payments')
            ->join('orders', 'orders.id', '=', 'payments.order_id')
            ->where('orders.status', 'paid')
            ->whereBetween('orders.paid_at', [$from, $to])
            ->when($ids !== null, fn ($q) => $q->whereIn('orders.branch_id', $ids))
            ->selectRaw("coalesce(sum(case when payments.method = 'tunai' then payments.amount else 0 end), 0) as cash_total")
            ->selectRaw("coalesce(sum(case when payments.method <> 'tunai' then payments.amount else 0 end), 0) as noncash_total")
            ->first();

        $voidCount = Order::query()
            ->where('status', 'void')
            ->whereBetween('voided_at', [$from, $to])
            ->when($ids !== null, fn ($q) => $q->whereIn('branch_id', $ids))
            ->count();

        $byDay = $this->paidOrders($request)
            ->selectRaw('paid_at::date as date, count(*) as orders, coalesce(sum(grand_total), 0) as gross')
            ->groupByRaw('paid_at::date')
            ->orderByRaw('paid_at::date')
            ->get()
            ->map(fn ($row) => [
                'date' => (string) $row->date,
                'gross' => (int) $row->gross,
                'orders' => (int) $row->orders,
            ])
            ->values()
            ->all();

        $byChannel = $this->paidOrders($request)
            ->selectRaw('channel, count(*) as orders, coalesce(sum(grand_total), 0) as gross')
            ->groupBy('channel')
            ->orderByDesc('gross')
            ->get()
            ->map(fn ($row) => [
                'channel' => $row->channel,
                'orders' => (int) $row->orders,
                'gross' => (int) $row->gross,
            ])
            ->values()
            ->all();

        $byMethod = DB::table('payments')
            ->join('orders', 'orders.id', '=', 'payments.order_id')
            ->where('orders.status', 'paid')
            ->whereBetween('orders.paid_at', [$from, $to])
            ->when($ids !== null, fn ($q) => $q->whereIn('orders.branch_id', $ids))
            ->selectRaw('payments.method, coalesce(sum(payments.amount), 0) as total')
            ->groupBy('payments.method')
            ->orderByDesc('total')
            ->get()
            ->map(fn ($row) => ['method' => $row->method, 'total' => (int) $row->total])
            ->values()
            ->all();

        return [
            'summary' => [
                'gross' => $gross,
                'orders' => $orders,
                'aov' => $orders > 0 ? (int) round($gross / $orders) : 0,
                'discount' => (int) ($summary->discount ?? 0),
                'void_count' => $voidCount,
                'cash_total' => (int) ($payments->cash_total ?? 0),
                'noncash_total' => (int) ($payments->noncash_total ?? 0),
            ],
            'by_day' => $byDay,
            'by_channel' => $byChannel,
            'by_method' => $byMethod,
        ];
    }

    public function topProducts(Request $request): array
    {
        [$from, $to] = $this->range($request);
        $ids = $this->branchIds($request);
        $limit = min(100, max(1, $request->integer('limit', 20)));

        return DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->where('orders.status', 'paid')
            ->whereBetween('orders.paid_at', [$from, $to])
            ->when($ids !== null, fn ($q) => $q->whereIn('orders.branch_id', $ids))
            ->selectRaw('order_items.name, sum(order_items.qty) as qty, coalesce(sum(order_items.line_total), 0) as revenue')
            ->groupBy('order_items.name')
            ->orderByDesc('revenue')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'name' => $row->name,
                'qty' => (int) $row->qty,
                'revenue' => (int) $row->revenue,
            ])
            ->values()
            ->all();
    }

    public function peakHours(Request $request): array
    {
        $rows = $this->paidOrders($request)
            ->selectRaw('extract(hour from paid_at)::int as hour, count(*) as orders, coalesce(sum(grand_total), 0) as gross')
            ->groupByRaw('extract(hour from paid_at)')
            ->orderByRaw('extract(hour from paid_at)')
            ->get()
            ->keyBy('hour');

        $result = [];
        for ($hour = 0; $hour < 24; $hour++) {
            $result[] = [
                'hour' => $hour,
                'orders' => (int) ($rows[$hour]->orders ?? 0),
                'gross' => (int) ($rows[$hour]->gross ?? 0),
            ];
        }

        return $result;
    }

    public function serviceLevel(Request $request): array
    {
        [$from, $to] = $this->range($request);
        $ids = $this->branchIds($request);

        $rows = DB::table('order_events as ready')
            ->join('orders', 'orders.id', '=', 'ready.order_id')
            ->join('order_events as created', function ($join) {
                $join->on('created.order_id', '=', 'ready.order_id')
                    ->where('created.type', '=', 'created');
            })
            ->where('ready.type', 'ready')
            ->whereBetween('ready.created_at', [$from, $to])
            ->when($ids !== null, fn ($q) => $q->whereIn('orders.branch_id', $ids))
            ->whereNotNull('created.created_at')
            ->whereNotNull('ready.created_at')
            ->selectRaw("coalesce(ready.payload->>'station', 'kitchen') as station")
            ->selectRaw('greatest(0, extract(epoch from (ready.created_at - created.created_at))) as seconds')
            ->selectRaw('ready.order_id')
            ->get();

        $durations = $rows->pluck('seconds')->map(fn ($v) => (int) $v)->sort()->values();
        $avg = $durations->isNotEmpty() ? (int) round($durations->avg()) : 0;
        $p90 = $durations->isNotEmpty()
            ? (int) $durations->get(min($durations->count() - 1, (int) ceil($durations->count() * 0.9) - 1))
            : 0;

        $byStation = [];
        foreach (['kitchen', 'bar'] as $station) {
            $subset = $rows->where('station', $station)->pluck('seconds')->map(fn ($v) => (int) $v);
            $byStation[$station] = $subset->isNotEmpty() ? (int) round($subset->avg()) : 0;
        }

        $lateOrders = $rows->where('seconds', '>', 900)->pluck('order_id')->unique()->count();

        return [
            'avg_seconds' => $avg,
            'p90_seconds' => $p90,
            'by_station' => $byStation,
            'late_orders' => $lateOrders,
        ];
    }

    public function waiterPerformance(Request $request): array
    {
        [$from, $to] = $this->range($request);
        $ids = $this->branchIds($request);

        $orderRows = DB::table('orders')
            ->join('users', 'users.id', '=', 'orders.user_id')
            ->where('orders.status', 'paid')
            ->whereBetween('orders.paid_at', [$from, $to])
            ->when($ids !== null, fn ($q) => $q->whereIn('orders.branch_id', $ids))
            ->selectRaw('users.id as user_id, users.name, count(*) as orders, coalesce(sum(orders.grand_total), 0) as revenue')
            ->groupBy('users.id', 'users.name')
            ->get()
            ->keyBy('user_id');

        $servedRows = DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->join('users', 'users.id', '=', 'order_items.served_by')
            ->whereNotNull('order_items.served_by')
            ->where('order_items.kitchen_status', 'served')
            ->whereBetween('orders.paid_at', [$from, $to])
            ->when($ids !== null, fn ($q) => $q->whereIn('orders.branch_id', $ids))
            ->selectRaw('users.id as user_id, users.name, count(*) as served_items')
            ->selectRaw("coalesce(avg(case when order_items.ready_at is not null then extract(epoch from (order_items.updated_at - order_items.ready_at)) end), 0) as avg_serve_seconds")
            ->groupBy('users.id', 'users.name')
            ->get()
            ->keyBy('user_id');

        return $orderRows->keys()
            ->merge($servedRows->keys())
            ->unique()
            ->map(function ($userId) use ($orderRows, $servedRows) {
                $order = $orderRows->get($userId);
                $served = $servedRows->get($userId);

                return [
                    'name' => $order->name ?? $served->name,
                    'orders' => (int) ($order->orders ?? 0),
                    'served_items' => (int) ($served->served_items ?? 0),
                    'avg_serve_seconds' => (int) round((float) ($served->avg_serve_seconds ?? 0)),
                    'revenue' => (int) ($order->revenue ?? 0),
                ];
            })
            ->sortByDesc('revenue')
            ->values()
            ->all();
    }

    public function shifts(Request $request): array
    {
        [$from, $to] = $this->range($request);
        $ids = $this->branchIds($request);

        return Shift::query()
            ->with(['branch:id,code,name', 'user:id,name'])
            ->whereBetween('opened_at', [$from, $to])
            ->when($ids !== null, fn ($q) => $q->whereIn('branch_id', $ids))
            ->orderByDesc('opened_at')
            ->limit(500)
            ->get()
            ->map(fn (Shift $shift) => [
                'id' => $shift->id,
                'branch' => $shift->branch?->name,
                'branch_code' => $shift->branch?->code,
                'user' => $shift->user?->name,
                'status' => $shift->status,
                'opening_float' => (int) $shift->opening_float,
                'counted_cash' => $shift->counted_cash !== null ? (int) $shift->counted_cash : null,
                'expected_cash' => $shift->expected_cash !== null ? (int) $shift->expected_cash : null,
                'difference' => $shift->difference !== null ? (int) $shift->difference : null,
                'opened_at' => $shift->opened_at?->toIso8601String(),
                'closed_at' => $shift->closed_at?->toIso8601String(),
            ])
            ->values()
            ->all();
    }

    public function outlets(Request $request): array
    {
        [$from, $to] = $this->range($request);
        $ids = $this->branchIds($request);

        return DB::table('orders')
            ->join('branches', 'branches.id', '=', 'orders.branch_id')
            ->where('orders.status', 'paid')
            ->whereBetween('orders.paid_at', [$from, $to])
            ->when($ids !== null, fn ($q) => $q->whereIn('orders.branch_id', $ids))
            ->selectRaw('branches.code as branch_code, branches.name as branch, count(*) as orders, coalesce(sum(orders.grand_total), 0) as gross')
            ->groupBy('branches.id', 'branches.code', 'branches.name')
            ->orderByDesc('gross')
            ->get()
            ->map(fn ($row) => [
                'branch_code' => $row->branch_code,
                'branch' => $row->branch,
                'orders' => (int) $row->orders,
                'gross' => (int) $row->gross,
                'aov' => (int) $row->orders > 0 ? (int) round($row->gross / $row->orders) : 0,
            ])
            ->values()
            ->all();
    }
}
