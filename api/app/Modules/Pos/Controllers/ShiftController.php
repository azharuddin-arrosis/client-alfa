<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Models\Branch;
use App\Modules\Pos\Models\Shift;
use App\Modules\Pos\Services\ShiftService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ShiftController extends Controller
{
    public function __construct(private readonly ShiftService $shifts)
    {
    }

    public function current(Request $request): JsonResponse
    {
        $user = $request->user();

        $shift = Shift::query()
            ->where('user_id', $user->id)
            ->where('status', 'open')
            ->latest('opened_at')
            ->first();

        if (! $shift) {
            return response()->json(['data' => null]);
        }

        return response()->json([
            'data' => $this->payload($shift),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('shift.open'), 403);

        $data = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'opening_float' => ['required', 'integer', 'min:0', 'max:100000000'],
        ]);

        $user = $request->user();

        $existing = Shift::query()
            ->where('user_id', $user->id)
            ->where('status', 'open')
            ->first();

        if ($existing) {
            return response()->json([
                'message' => 'Masih ada shift terbuka. Tutup dulu sebelum membuka shift baru.',
                'data' => $this->payload($existing),
            ], 422);
        }

        $shift = Shift::create([
            'branch_id' => $data['branch_id'],
            'user_id' => $user->id,
            'status' => 'open',
            'opening_float' => $data['opening_float'],
            'opened_at' => now(),
        ]);

        return response()->json(['data' => $this->payload($shift)], 201);
    }

    public function cashMovement(Request $request, Shift $shift): JsonResponse
    {
        abort_unless($request->user()->can('shift.close'), 403);
        $this->ensureOpen($shift);

        $data = $request->validate([
            'type' => ['required', 'in:in,out'],
            'amount' => ['required', 'integer', 'min:1', 'max:100000000'],
            'reason' => ['required', 'string', 'max:120'],
        ]);

        $shift->movements()->create([
            'type' => $data['type'],
            'amount' => $data['amount'],
            'reason' => $data['reason'],
            'user_id' => $request->user()->id,
        ]);

        return response()->json(['data' => $this->payload($shift->refresh())], 201);
    }

    /**
     * Blind close: kasir kirim hasil hitung fisik, server menghitung expected & selisih.
     */
    public function close(Request $request, Shift $shift): JsonResponse
    {
        abort_unless($request->user()->can('shift.close'), 403);
        $this->ensureOpen($shift);

        $data = $request->validate([
            'counted_cash' => ['required', 'integer', 'min:0', 'max:1000000000'],
            'deposit_amount' => ['nullable', 'integer', 'min:0', 'max:1000000000'],
            'left_cash' => ['nullable', 'integer', 'min:0', 'max:1000000000'],
            'handover_to' => ['nullable', 'integer', 'exists:users,id'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $deposit = (int) ($data['deposit_amount'] ?? 0);
        $left = (int) ($data['left_cash'] ?? 0);

        if (($deposit + $left) > $data['counted_cash']) {
            return response()->json([
                'message' => 'Setoran + sisa laci tidak boleh melebihi kas dihitung.',
            ], 422);
        }

        $expected = $this->shifts->expectedCash($shift);

        DB::transaction(function () use ($shift, $data, $expected, $deposit, $left) {
            $shift->update([
                'status' => 'closed',
                'closed_at' => now(),
                'counted_cash' => $data['counted_cash'],
                'expected_cash' => $expected,
                'difference' => $data['counted_cash'] - $expected,
                'deposit_amount' => $deposit,
                'left_cash' => $left,
                'handover_to' => $data['handover_to'] ?? null,
                'notes' => $data['notes'] ?? null,
            ]);
        });

        return response()->json(['data' => $this->payload($shift->refresh())]);
    }

    public function show(Shift $shift): JsonResponse
    {
        return response()->json(['data' => $this->payload($shift)]);
    }

    private function ensureOpen(Shift $shift): void
    {
        abort_if($shift->status !== 'open', 422, 'Shift sudah ditutup.');
    }

    /** @return array<string, mixed> */
    private function payload(Shift $shift): array
    {
        $summary = $this->shifts->summary($shift);
        $shift->loadMissing('branch');

        return [
            'id' => $shift->id,
            'branch_id' => $shift->branch_id,
            'branch_name' => $shift->branch?->name,
            'service_rate' => (float) ($shift->branch?->service_rate ?? 0),
            'tax_rate' => (float) ($shift->branch?->tax_rate ?? 0),
            'tax_label' => $shift->branch?->tax_label,
            'rounding_to' => (int) ($shift->branch?->rounding_to ?? 0),
            'user_id' => $shift->user_id,
            'status' => $shift->status,
            'opening_float' => $shift->opening_float,
            'opened_at' => $shift->opened_at?->toIso8601String(),
            'closed_at' => $shift->closed_at?->toIso8601String(),
            'counted_cash' => $shift->counted_cash,
            'expected_cash' => $shift->expected_cash ?? $summary['expected_cash'],
            'difference' => $shift->difference,
            'deposit_amount' => $shift->deposit_amount,
            'left_cash' => $shift->left_cash,
            'handover_to' => $shift->handover_to,
            'handover_to_name' => $shift->handover_to
                ? \App\Models\User::query()->whereKey($shift->handover_to)->value('name')
                : null,
            'notes' => $shift->notes,
            'movements' => $shift->movements()->latest()->get()->map(fn ($movement) => [
                'id' => $movement->id,
                'type' => $movement->type,
                'amount' => $movement->amount,
                'reason' => $movement->reason,
                'created_at' => $movement->created_at?->toIso8601String(),
            ]),
            'summary' => $summary,
        ];
    }
}
