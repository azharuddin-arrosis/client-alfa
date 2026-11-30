<?php

namespace App\Modules\Pos\Services;

use App\Modules\Pos\Models\Order;
use App\Modules\Pos\Models\Shift;

class ShiftService
{
    public function expectedCash(Shift $shift): int
    {
        $cashSales = (int) Order::query()
            ->where('shift_id', $shift->id)
            ->where('status', 'paid')
            ->join('payments', 'payments.order_id', '=', 'orders.id')
            ->where('payments.method', 'tunai')
            ->sum('payments.amount');

        $cashIn = (int) $shift->movements()->where('type', 'in')->sum('amount');
        $cashOut = (int) $shift->movements()->where('type', 'out')->sum('amount');

        return (int) $shift->opening_float + $cashSales + $cashIn - $cashOut;
    }

    /**
     * Ringkasan Z-report: penjualan per metode, jumlah order, kas keluar-masuk.
     *
     * @return array<string, mixed>
     */
    public function summary(Shift $shift): array
    {
        $orders = Order::query()->where('shift_id', $shift->id);

        $paidOrders = (clone $orders)->where('status', 'paid');

        $byMethod = (clone $paidOrders)
            ->join('payments', 'payments.order_id', '=', 'orders.id')
            ->selectRaw('payments.method as method, sum(payments.amount) as total')
            ->groupBy('payments.method')
            ->pluck('total', 'method')
            ->map(fn ($value) => (int) $value)
            ->all();

        return [
            'orders_count' => (clone $orders)->count(),
            'paid_count' => (clone $paidOrders)->count(),
            'void_count' => (clone $orders)->where('status', 'void')->count(),
            'gross_sales' => (int) (clone $paidOrders)->sum('grand_total'),
            'by_method' => $byMethod,
            'cash_in' => (int) $shift->movements()->where('type', 'in')->sum('amount'),
            'cash_out' => (int) $shift->movements()->where('type', 'out')->sum('amount'),
            'expected_cash' => $this->expectedCash($shift),
        ];
    }
}
