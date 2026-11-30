<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Models\DiningTable;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Pos\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class TableController extends Controller
{
    /**
     * Transisi status meja yang diizinkan (selain transisi ke status yang sama).
     * dirty -> available hanya lewat /clean, available -> bill_printed tidak masuk akal.
     */
    private const TRANSITIONS = [
        'available' => ['occupied'],
        'occupied' => ['bill_printed', 'dirty', 'available'],
        'bill_printed' => ['occupied', 'dirty', 'available'],
        'dirty' => ['occupied'],
    ];

    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('order.read'), 403);

        $branchId = $request->integer('branch_id') ?: $request->user()->branch_id;
        $branchId = $branchId !== null ? (int) $branchId : null;

        abort_unless(BranchScope::canAccessBranch($request->user(), $branchId), 403);

        $tables = DiningTable::query()
            ->with(['currentOrder:id,code,status,subtotal,discount_total,service_total,tax_total,grand_total', 'currentOrder.items:id,order_id,qty,line_total'])
            ->when($branchId, fn ($query, $id) => $query->where('branch_id', $id))
            ->where('is_active', true)
            ->orderBy('area')
            ->orderBy('code')
            ->get();

        $rows = $tables->map(fn (DiningTable $table) => $this->payload($table))->values();

        return response()->json([
            'data' => $rows,
            'meta' => [
                'branch_id' => $branchId,
                'summary' => [
                    'total' => $rows->count(),
                    'occupied' => $rows->where('status', 'occupied')->count(),
                    'bill_printed' => $rows->where('status', 'bill_printed')->count(),
                    'available' => $rows->where('status', 'available')->count(),
                    'dirty' => $rows->where('status', 'dirty')->count(),
                ],
            ],
        ]);
    }

    public function update(Request $request, DiningTable $table): JsonResponse
    {
        abort_unless($request->user()->can('order.create'), 403);
        abort_unless(BranchScope::canAccessBranch($request->user(), $table->branch_id), 403);

        $data = $request->validate([
            'status' => ['required', 'in:available,occupied,bill_printed,dirty'],
            'pax' => ['sometimes', 'integer', 'min:0', 'max:50'],
        ]);

        $current = $table->status ?: 'available';

        if ($data['status'] !== $current) {
            $this->assertTransition($current, $data['status']);
            $this->applyStatus($table, $data['status']);
        }

        if (array_key_exists('pax', $data)) {
            $table->pax = (int) $data['pax'];
        }

        $table->save();

        return response()->json(['data' => $this->payload($table->fresh('currentOrder'))]);
    }

    public function occupy(Request $request, DiningTable $table): JsonResponse
    {
        abort_unless($request->user()->can('order.create'), 403);
        abort_unless(BranchScope::canAccessBranch($request->user(), $table->branch_id), 403);

        if ($table->status === 'occupied') {
            throw ValidationException::withMessages([
                'status' => ['Meja sudah terisi.'],
            ]);
        }

        $data = $request->validate([
            'pax' => ['required', 'integer', 'min:1', 'max:50'],
            'order_id' => ['nullable', 'integer', 'exists:orders,id'],
        ]);

        if (! empty($data['order_id'])) {
            $order = Order::query()->findOrFail($data['order_id']);

            if ((int) $order->branch_id !== (int) $table->branch_id) {
                throw ValidationException::withMessages([
                    'order_id' => ['Order bukan milik cabang meja ini.'],
                ]);
            }
        }

        $table->forceFill([
            'status' => 'occupied',
            'current_order_id' => $data['order_id'] ?? null,
            'occupied_at' => now(),
            'pax' => (int) $data['pax'],
        ])->save();

        return response()->json(['data' => $this->payload($table->fresh('currentOrder'))]);
    }

    public function release(Request $request, DiningTable $table): JsonResponse
    {
        abort_unless($request->user()->can('order.create'), 403);
        abort_unless(BranchScope::canAccessBranch($request->user(), $table->branch_id), 403);

        $table->forceFill([
            'status' => 'dirty',
            'current_order_id' => null,
            'occupied_at' => null,
        ])->save();

        return response()->json(['data' => $this->payload($table->fresh('currentOrder'))]);
    }

    public function clean(Request $request, DiningTable $table): JsonResponse
    {
        abort_unless($request->user()->can('order.create'), 403);
        abort_unless(BranchScope::canAccessBranch($request->user(), $table->branch_id), 403);

        $table->forceFill([
            'status' => 'available',
            'current_order_id' => null,
            'occupied_at' => null,
            'pax' => 0,
        ])->save();

        return response()->json(['data' => $this->payload($table->fresh('currentOrder'))]);
    }

    private function assertTransition(string $from, string $to): void
    {
        if (! in_array($to, self::TRANSITIONS[$from] ?? [], true)) {
            throw ValidationException::withMessages([
                'status' => ["Tidak bisa pindah meja dari {$from} ke {$to}."],
            ]);
        }
    }

    private function applyStatus(DiningTable $table, string $status): void
    {
        $table->status = $status;

        if ($status === 'occupied') {
            $table->occupied_at ??= now();

            return;
        }

        $table->occupied_at = null;
        $table->current_order_id = null;

        if ($status === 'available') {
            $table->pax = 0;
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(DiningTable $table): array
    {
        return [
            'id' => $table->id,
            'branch_id' => $table->branch_id,
            'code' => $table->code,
            'area' => $table->area,
            'capacity' => $table->capacity,
            'status' => $table->status ?: 'available',
            'pax' => $table->pax,
            'occupied_at' => $table->occupied_at?->toIso8601String(),
            'current_order_id' => $table->current_order_id,
            'current_order_code' => $table->currentOrder?->code,
            'bill_total' => $table->currentOrder && $table->currentOrder->status !== 'void'
                ? (int) $table->currentOrder->grand_total
                : 0,
            'bill_items' => $table->currentOrder && $table->currentOrder->status !== 'void'
                ? (int) $table->currentOrder->items->sum('qty')
                : 0,
        ];
    }
}
