<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Models\DiningTable;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Pos\Models\Order;
use App\Modules\Pos\Models\TableSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class TableSessionController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('order.create'), 403);

        $data = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'table_id' => ['required', 'integer', 'exists:dining_tables,id'],
            'pax' => ['required', 'integer', 'min:1', 'max:50'],
            'order_id' => ['nullable', 'integer', 'exists:orders,id'],
        ]);

        abort_unless(BranchScope::canAccessBranch($request->user(), (int) $data['branch_id']), 403);

        $table = DiningTable::query()->findOrFail($data['table_id']);

        if ((int) $table->branch_id !== (int) $data['branch_id']) {
            throw ValidationException::withMessages([
                'table_id' => ['Meja bukan milik cabang ini.'],
            ]);
        }

        $order = null;

        if (! empty($data['order_id'])) {
            $order = Order::query()->findOrFail($data['order_id']);

            if ((int) $order->branch_id !== (int) $table->branch_id) {
                throw ValidationException::withMessages([
                    'order_id' => ['Order bukan milik cabang meja ini.'],
                ]);
            }
        }

        $session = DB::transaction(function () use ($data, $table, $order, $request) {
            $session = TableSession::create([
                'branch_id' => (int) $data['branch_id'],
                'table_id' => $table->id,
                'opened_by' => $request->user()->id,
                'pax' => (int) $data['pax'],
                'status' => 'open',
                'opened_at' => now(),
            ]);

            $table->forceFill([
                'status' => 'occupied',
                'current_order_id' => $order?->id,
                'occupied_at' => now(),
                'pax' => (int) $data['pax'],
            ])->save();

            if ($order) {
                $order->update(['table_session_id' => $session->id, 'table_id' => $table->id]);
            }

            return $session;
        });

        return response()->json(['data' => $this->payload($session->load('table', 'orders'))], 201);
    }

    public function close(Request $request, TableSession $tableSession): JsonResponse
    {
        abort_unless($request->user()->can('order.create'), 403);
        abort_unless(BranchScope::canAccessBranch($request->user(), (int) $tableSession->branch_id), 403);

        if ($tableSession->status === 'closed') {
            throw ValidationException::withMessages(['status' => ['Session meja sudah ditutup.']]);
        }

        DB::transaction(function () use ($tableSession) {
            $tableSession->update(['status' => 'closed', 'closed_at' => now()]);

            DiningTable::query()
                ->whereKey($tableSession->table_id)
                ->update([
                    'status' => 'dirty',
                    'current_order_id' => null,
                    'occupied_at' => null,
                ]);
        });

        return response()->json(['data' => $this->payload($tableSession->fresh(['table', 'orders']))]);
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(TableSession $session): array
    {
        return [
            'id' => $session->id,
            'branch_id' => $session->branch_id,
            'table_id' => $session->table_id,
            'table' => $session->table?->code,
            'table_status' => $session->table?->status,
            'opened_by' => $session->opened_by,
            'pax' => $session->pax,
            'status' => $session->status,
            'opened_at' => $session->opened_at?->toIso8601String(),
            'closed_at' => $session->closed_at?->toIso8601String(),
            'order_ids' => $session->orders->pluck('id')->values(),
        ];
    }
}
