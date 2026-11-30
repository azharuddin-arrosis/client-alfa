<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Pos\Models\Order;
use App\Modules\Pos\Models\OrderItem;
use App\Modules\Pos\Services\KitchenService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class KitchenController extends Controller
{
    public function __construct(private readonly KitchenService $kitchen)
    {
    }

    public function queue(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('order.read'), 403);

        $branchId = $request->integer('branch_id') ?: $request->user()->branch_id;
        $branchId = $branchId !== null ? (int) $branchId : null;

        abort_unless(BranchScope::canAccessBranch($request->user(), $branchId), 403);

        return response()->json($this->kitchen->queue($branchId));
    }

    public function advance(Request $request, OrderItem $orderItem): JsonResponse
    {
        abort_unless($request->user()->can('order.read'), 403);

        $order = $orderItem->order;
        abort_unless(BranchScope::canAccessBranch($request->user(), $order->branch_id), 403);

        $data = $request->validate([
            'status' => ['required', 'in:queued,cooking,ready,served'],
        ]);

        $orderItem = $this->kitchen->advance($orderItem, $data['status']);

        return response()->json([
            'data' => $this->kitchen->itemPayload($orderItem),
            'order' => [
                'id' => $order->id,
                'code' => $order->code,
            ],
        ]);
    }
}
