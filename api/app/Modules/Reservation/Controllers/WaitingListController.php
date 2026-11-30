<?php

namespace App\Modules\Reservation\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Reservation\Models\WaitingList;
use App\Modules\Reservation\Services\ReservationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WaitingListController extends Controller
{
    public function __construct(private readonly ReservationService $reservations)
    {
    }

    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('reservation.manage'), 403);

        $data = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'status' => ['nullable', 'in:waiting,notified,seated,cancelled'],
        ]);

        abort_unless(BranchScope::canAccessBranch($request->user(), (int) $data['branch_id']), 403);

        $entries = WaitingList::query()
            ->where('branch_id', $data['branch_id'])
            ->when($data['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->orderByDesc('joined_at')
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'data' => $entries->map(fn (WaitingList $entry) => $this->payload($entry))->values(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('reservation.manage'), 403);

        $data = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'name' => ['required', 'string', 'max:100'],
            'phone' => ['required', 'string', 'max:30'],
            'pax' => ['required', 'integer', 'min:1', 'max:100'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        abort_unless(BranchScope::canAccessBranch($request->user(), (int) $data['branch_id']), 403);

        $entry = $this->reservations->addWaiting($data);

        return response()->json(['data' => $this->payload($entry)], 201);
    }

    public function notify(Request $request, WaitingList $waitingList): JsonResponse
    {
        abort_unless($request->user()->can('reservation.manage'), 403);

        $result = $this->reservations->notifyWaiting($waitingList);

        return response()->json([
            'data' => $this->payload($result['entry']),
            'notification' => $result['notification'],
        ]);
    }

    public function seat(Request $request, WaitingList $waitingList): JsonResponse
    {
        abort_unless($request->user()->can('reservation.manage'), 403);

        return response()->json(['data' => $this->payload($this->reservations->seatWaiting($waitingList))]);
    }

    public function cancel(Request $request, WaitingList $waitingList): JsonResponse
    {
        abort_unless($request->user()->can('reservation.manage'), 403);

        return response()->json(['data' => $this->payload($this->reservations->cancelWaiting($waitingList))]);
    }

    /** @return array<string, mixed> */
    private function payload(WaitingList $entry): array
    {
        return [
            'id' => $entry->id,
            'branch_id' => $entry->branch_id,
            'name' => $entry->name,
            'phone' => $entry->phone,
            'pax' => $entry->pax,
            'status' => $entry->status,
            'joined_at' => $entry->joined_at?->toIso8601String(),
            'notified_at' => $entry->notified_at?->toIso8601String(),
            'note' => $entry->note,
        ];
    }
}
