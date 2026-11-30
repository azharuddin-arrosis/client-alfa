<?php

namespace App\Modules\Crm\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Crm\Models\Customer;
use App\Modules\Crm\Services\LoyaltyService;
use App\Modules\Pos\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LoyaltyController extends Controller
{
    public function __construct(private readonly LoyaltyService $loyalty)
    {
    }

    public function earn(Request $request): JsonResponse
    {
        $this->authorizePermission($request, 'loyalty.manage');

        $data = $request->validate([
            'customer_id' => ['required', 'integer', 'exists:customers,id'],
            'order_id' => ['required', 'integer', 'exists:orders,id'],
        ]);

        $ledger = $this->loyalty->earn(
            Customer::findOrFail($data['customer_id']),
            Order::findOrFail($data['order_id']),
            $request->user(),
        );

        return response()->json([
            'points' => $ledger->points,
            'balance_after' => $ledger->balance_after,
            'ledger' => $ledger,
        ]);
    }

    public function redeem(Request $request): JsonResponse
    {
        $this->authorizePermission($request, 'loyalty.manage');

        $data = $request->validate([
            'customer_id' => ['required', 'integer', 'exists:customers,id'],
            'order_id' => ['required', 'integer', 'exists:orders,id'],
            'points' => ['required', 'integer', 'min:1'],
        ]);

        $result = $this->loyalty->redeem(
            Customer::findOrFail($data['customer_id']),
            (int) $data['points'],
            Order::findOrFail($data['order_id']),
            $request->user(),
        );

        return response()->json([
            'points' => $result['points'],
            'discount' => $result['value'],
            'balance_after' => $result['balance_after'],
            'ledger' => $result['ledger'],
        ]);
    }

    private function authorizePermission(Request $request, string $permission): void
    {
        abort_unless($request->user()?->can($permission), 403, 'Tidak punya izin.');
    }
}
