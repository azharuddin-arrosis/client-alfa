<?php

namespace App\Modules\Reservation\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Reservation\Models\Reservation;
use App\Modules\Reservation\Services\ReservationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReservationController extends Controller
{
    public function __construct(private readonly ReservationService $reservations)
    {
    }

    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('reservation.manage'), 403);

        $data = $request->validate([
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'date' => ['nullable', 'date'],
            'status' => ['nullable', 'in:pending,confirmed,seated,no_show,cancelled'],
        ]);

        if (isset($data['branch_id'])) {
            abort_unless(BranchScope::canAccessBranch($request->user(), (int) $data['branch_id']), 403);
        }

        $reservations = Reservation::query()
            ->with('order')
            ->when($data['branch_id'] ?? null, fn ($query, $id) => $query->where('branch_id', $id))
            ->when($data['date'] ?? null, fn ($query, $date) => $query->whereDate('slot_start', $date))
            ->when($data['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'data' => $reservations->map(fn (Reservation $reservation) => $this->payload($reservation))->values(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('reservation.manage'), 403);

        $data = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'customer_name' => ['required', 'string', 'max:100'],
            'phone' => ['required', 'string', 'max:30'],
            'pax' => ['required', 'integer', 'min:1', 'max:100'],
            'slot_start' => ['required', 'date'],
            'estimated_amount' => ['nullable', 'integer', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        abort_unless(BranchScope::canAccessBranch($request->user(), (int) $data['branch_id']), 403);

        $reservation = $this->reservations->create($data, $request->user()->id);

        return response()->json(['data' => $this->payload($reservation)], 201);
    }

    public function confirm(Request $request, Reservation $reservation): JsonResponse
    {
        abort_unless($request->user()->can('reservation.manage'), 403);

        $data = $request->validate([
            'deposit_paid' => ['required', 'integer', 'min:0'],
        ]);

        $reservation = $this->reservations->confirm($reservation, (int) $data['deposit_paid']);

        return response()->json(['data' => $this->payload($reservation)]);
    }

    public function seat(Request $request, Reservation $reservation): JsonResponse
    {
        abort_unless($request->user()->can('reservation.manage'), 403);

        $reservation = $this->reservations->seat($reservation);

        return response()->json(['data' => $this->payload($reservation)]);
    }

    public function deposit(Request $request, Reservation $reservation): JsonResponse
    {
        abort_unless($request->user()->can('reservation.manage'), 403);
        abort_unless(BranchScope::canAccessBranch($request->user(), (int) $reservation->branch_id), 403);

        $data = $request->validate([
            'amount' => ['required', 'integer', 'min:1'],
            'method' => ['required', 'in:tunai,qris,card,transfer'],
            'reference' => ['nullable', 'string', 'max:100'],
        ]);

        $reservation = $this->reservations->payDeposit($reservation, $data);

        return response()->json(['data' => $this->payload($reservation)]);
    }

    public function refund(Request $request, Reservation $reservation): JsonResponse
    {
        abort_unless($request->user()->can('reservation.manage'), 403);
        abort_unless(BranchScope::canAccessBranch($request->user(), (int) $reservation->branch_id), 403);

        $data = $request->validate([
            'reason' => ['nullable', 'string', 'max:200'],
        ]);

        $reservation = $this->reservations->refundDeposit($reservation, $data);

        return response()->json(['data' => $this->payload($reservation)]);
    }

    public function cancel(Request $request, Reservation $reservation): JsonResponse
    {
        abort_unless($request->user()->can('reservation.manage'), 403);

        $reservation = $this->reservations->cancel($reservation);

        return response()->json(['data' => $this->payload($reservation)]);
    }

    /** @return array<string, mixed> */
    private function payload(Reservation $reservation): array
    {
        return [
            'id' => $reservation->id,
            'branch_id' => $reservation->branch_id,
            'customer_name' => $reservation->customer_name,
            'phone' => $reservation->phone,
            'pax' => $reservation->pax,
            'slot_start' => $reservation->slot_start?->toIso8601String(),
            'slot_end' => $reservation->slot_end?->toIso8601String(),
            'status' => $reservation->status,
            'deposit_required' => $reservation->deposit_required,
            'deposit_paid' => $reservation->deposit_paid,
            'deposit_method' => $reservation->deposit_method,
            'deposit_paid_at' => $reservation->deposit_paid_at?->toIso8601String(),
            'deposit_refunded_at' => $reservation->deposit_refunded_at?->toIso8601String(),
            'order_id' => $reservation->order_id,
            'notes' => $reservation->notes,
            'created_at' => $reservation->created_at?->toIso8601String(),
        ];
    }
}
