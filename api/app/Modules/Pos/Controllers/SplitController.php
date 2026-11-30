<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Pos\Models\Order;
use App\Modules\Pos\Services\OrderSplitService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SplitController extends Controller
{
    public function __construct(private readonly OrderSplitService $splits)
    {
    }

    public function split(Request $request, Order $order): JsonResponse
    {
        abort_unless($request->user()->can('order.create'), 403);

        $data = $request->validate([
            'type' => ['required', 'in:item,seat,custom'],
            'items' => ['required_if:type,item', 'array', 'min:1'],
            'items.*.item_id' => ['required', 'integer'],
            'items.*.qty' => ['nullable', 'integer', 'min:1'],
            'items.*.label' => ['nullable', 'string', 'max:60'],
            'seats' => ['required_if:type,seat', 'array', 'min:1'],
            'seats.*.seat_no' => ['required', 'integer', 'min:1', 'max:50'],
            'seats.*.label' => ['nullable', 'string', 'max:60'],
            'custom' => ['required_if:type,custom', 'array', 'min:1'],
            'custom.*.label' => ['required', 'string', 'max:60'],
            'custom.*.amount' => ['required', 'integer', 'min:1'],
        ]);

        $splits = match ($data['type']) {
            'item' => $this->splits->splitByItems($order, $data['items']),
            'seat' => $this->splits->splitBySeat($order, $data['seats']),
            default => $this->splits->splitCustom($order, $data['custom']),
        };

        return response()->json(['data' => $this->rows($splits)], 201);
    }

    public function merge(Request $request, Order $order): JsonResponse
    {
        abort_unless($request->user()->can('order.create'), 403);

        $data = $request->validate([
            'order_ids' => ['required', 'array', 'min:1'],
            'order_ids.*' => ['integer', 'exists:orders,id'],
        ]);

        $merged = $this->splits->merge($order, $data['order_ids']);

        return response()->json([
            'data' => [
                'id' => $merged->id,
                'code' => $merged->code,
                'status' => $merged->status,
                'subtotal' => $merged->subtotal,
                'service_total' => $merged->service_total,
                'tax_total' => $merged->tax_total,
                'grand_total' => $merged->grand_total,
                'item_count' => $merged->items->count(),
            ],
        ]);
    }

    /**
     * @param  iterable<int, \App\Modules\Pos\Models\OrderSplit>  $splits
     * @return array<int, array<string, mixed>>
     */
    private function rows(iterable $splits): array
    {
        $rows = [];

        foreach ($splits as $split) {
            $rows[] = [
                'id' => $split->id,
                'label' => $split->label,
                'type' => $split->type,
                'amount' => $split->amount,
                'paid_total' => $split->paid_total,
                'status' => $split->status,
            ];
        }

        return $rows;
    }
}
