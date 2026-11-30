<?php

namespace App\Modules\Attendance\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Attendance\Models\Attendance;
use App\Modules\Attendance\Services\AttendanceService;
use App\Modules\Branch\Support\BranchScope;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AttendanceController extends Controller
{
    public function __construct(private readonly AttendanceService $attendances)
    {
    }

    public function clock(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('attendance.clock'), 403);

        $data = $request->validate([
            'method' => ['required', 'in:pin,qr,gps'],
            'pin' => ['nullable', 'string', 'max:10'],
            'qr_token' => ['nullable', 'string', 'max:64'],
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
            'accuracy' => ['nullable', 'numeric', 'min:0'],
            'device' => ['nullable', 'string', 'max:100'],
            'type' => ['nullable', 'in:in,out'],
        ]);

        $attendance = $this->attendances->clock($request->user(), $data);

        return response()->json(['data' => $this->payload($attendance)], 201);
    }

    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('attendance.manage'), 403);

        $data = $request->validate([
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'date' => ['nullable', 'date'],
        ]);

        $branchId = isset($data['branch_id'])
            ? (int) $data['branch_id']
            : (int) ($request->user()->branch_id ?? 0);

        if ($branchId > 0) {
            abort_unless(BranchScope::canAccessBranch($request->user(), $branchId), 403);
        }

        $date = $data['date'] ?? now()->toDateString();

        $attendances = Attendance::query()
            ->where('branch_id', $branchId)
            ->whereDate('at', $date)
            ->orderByDesc('at')
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'data' => $attendances->map(fn (Attendance $attendance) => $this->payload($attendance))->values(),
        ]);
    }

    public function qrToken(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('attendance.manage'), 403);

        $data = $request->validate([
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
        ]);

        $branchId = isset($data['branch_id'])
            ? (int) $data['branch_id']
            : (int) ($request->user()->branch_id ?? 0);

        abort_if($branchId === 0, 422, 'Tentukan cabang untuk token QR.');

        abort_unless(BranchScope::canAccessBranch($request->user(), $branchId), 403);

        $token = $this->attendances->createQrToken($request->user(), $branchId);

        return response()->json([
            'data' => [
                'token' => $token->token,
                'branch_id' => $token->branch_id,
                'expires_at' => $token->expires_at?->toIso8601String(),
            ],
        ], 201);
    }

    /** @return array<string, mixed> */
    private function payload(Attendance $attendance): array
    {
        return [
            'id' => $attendance->id,
            'branch_id' => $attendance->branch_id,
            'user_id' => $attendance->user_id,
            'type' => $attendance->type,
            'method' => $attendance->method,
            'at' => $attendance->at?->toIso8601String(),
            'lat' => $attendance->lat,
            'lng' => $attendance->lng,
            'accuracy' => $attendance->accuracy,
            'device' => $attendance->device,
        ];
    }
}
