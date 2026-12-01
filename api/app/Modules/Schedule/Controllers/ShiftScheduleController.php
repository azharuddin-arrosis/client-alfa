<?php

namespace App\Modules\Schedule\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Schedule\Models\ShiftSchedule;
use App\Modules\Schedule\Models\WorkShift;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class ShiftScheduleController extends Controller
{
    private function authorizeSchedule(Request $request): void
    {
        abort_unless(
            $request->user()?->can('shift.open') || $request->user()?->can('user.manage'),
            403,
        );
    }

    /** Master shift kerja per cabang (Pagi/Siang/Malam). */
    public function shifts(Request $request): JsonResponse
    {
        $this->authorizeSchedule($request);

        $branchId = $this->branchId($request);

        $rows = WorkShift::query()
            ->where('branch_id', $branchId)
            ->where('is_active', true)
            ->orderBy('start_time')
            ->get()
            ->map(fn (WorkShift $shift) => [
                'id' => $shift->id,
                'name' => $shift->name,
                'start_time' => substr((string) $shift->start_time, 0, 5),
                'end_time' => substr((string) $shift->end_time, 0, 5),
                'crosses_midnight' => $shift->crosses_midnight,
            ]);

        return response()->json(['data' => $rows]);
    }

    /** Jadwal per rentang tanggal + daftar karyawan. */
    public function index(Request $request): JsonResponse
    {
        $this->authorizeSchedule($request);

        $data = $request->validate([
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
        ]);

        $branchId = $this->branchId($request);
        $from = Carbon::parse($data['date_from'] ?? now()->startOfWeek()->toDateString())->startOfDay();
        $to = Carbon::parse($data['date_to'] ?? $from->copy()->addDays(6)->toDateString())->endOfDay();

        $employees = $this->employees($branchId);

        $schedules = ShiftSchedule::query()
            ->with(['workShift:id,name,start_time,end_time'])
            ->where('branch_id', $branchId)
            ->whereBetween('date', [$from->toDateString(), $to->toDateString()])
            ->orderBy('date')
            ->get()
            ->map(fn (ShiftSchedule $row) => [
                'id' => $row->id,
                'user_id' => $row->user_id,
                'date' => $row->date?->toDateString(),
                'status' => $row->status,
                'note' => $row->note,
                'work_shift' => $row->workShift ? [
                    'id' => $row->workShift->id,
                    'name' => $row->workShift->name,
                    'start_time' => substr((string) $row->workShift->start_time, 0, 5),
                    'end_time' => substr((string) $row->workShift->end_time, 0, 5),
                ] : null,
            ]);

        return response()->json([
            'data' => [
                'branch_id' => $branchId,
                'date_from' => $from->toDateString(),
                'date_to' => $to->toDateString(),
                'employees' => $employees,
                'schedules' => $schedules,
            ],
        ]);
    }

    /** Simpan/ubah satu sel jadwal (user + tanggal). */
    public function store(Request $request): JsonResponse
    {
        $this->authorizeSchedule($request);

        $data = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'date' => ['required', 'date'],
            'status' => ['required', 'in:scheduled,off,leave'],
            'work_shift_id' => ['nullable', 'integer', 'exists:work_shifts,id'],
            'note' => ['nullable', 'string', 'max:200'],
        ]);

        $user = User::query()->findOrFail($data['user_id']);
        $branchId = (int) ($user->branch_id ?? $this->branchId($request));
        abort_unless(BranchScope::canAccessBranch($request->user(), $branchId), 403);

        if ($data['status'] === 'scheduled' && empty($data['work_shift_id'])) {
            return response()->json(['message' => 'Pilih shift kerja untuk status hadir.'], 422);
        }

        $schedule = ShiftSchedule::updateOrCreate(
            ['user_id' => $data['user_id'], 'date' => $data['date']],
            [
                'branch_id' => $branchId,
                'work_shift_id' => $data['status'] === 'scheduled' ? $data['work_shift_id'] : null,
                'status' => $data['status'],
                'note' => $data['note'] ?? null,
                'created_by' => $request->user()->id,
            ],
        );

        return response()->json(['data' => ['id' => $schedule->id]]);
    }

    public function destroy(Request $request, ShiftSchedule $schedule): JsonResponse
    {
        $this->authorizeSchedule($request);
        abort_unless(BranchScope::canAccessBranch($request->user(), (int) $schedule->branch_id), 403);

        $schedule->delete();

        return response()->json(null, 204);
    }

    /** Siapa yang sedang jaga & siapa yang off sekarang. */
    public function now(Request $request): JsonResponse
    {
        $this->authorizeSchedule($request);

        $branchId = $this->branchId($request);
        $now = now();
        $today = $now->toDateString();
        $yesterday = $now->copy()->subDay()->toDateString();
        $time = $now->format('H:i:s');

        $rows = ShiftSchedule::query()
            ->with(['user:id,name,employee_code', 'workShift'])
            ->where('branch_id', $branchId)
            ->whereIn('date', [$today, $yesterday])
            ->where('status', 'scheduled')
            ->get()
            ->filter(function (ShiftSchedule $row) use ($time, $today) {
                $shift = $row->workShift;
                if (! $shift) return false;
                $start = (string) $shift->start_time;
                $end = (string) $shift->end_time;

                if ($shift->crosses_midnight) {
                    return $row->date?->toDateString() === $today
                        ? $time >= $start
                        : $time < $end;
                }

                return $row->date?->toDateString() === $today && $time >= $start && $time < $end;
            })
            ->map(fn (ShiftSchedule $row) => [
                'user_id' => $row->user_id,
                'name' => $row->user?->name,
                'employee_code' => $row->user?->employee_code,
                'shift' => $row->workShift?->name,
                'start_time' => substr((string) $row->workShift?->start_time, 0, 5),
                'end_time' => substr((string) $row->workShift?->end_time, 0, 5),
            ])
            ->values();

        $scheduledUserIds = ShiftSchedule::query()
            ->where('branch_id', $branchId)
            ->where('date', $today)
            ->pluck('user_id')
            ->all();

        $off = collect($this->employees($branchId))
            ->reject(fn (array $employee) => in_array($employee['id'], $rows->pluck('user_id')->all(), true))
            ->map(fn (array $employee) => [
                'user_id' => $employee['id'],
                'name' => $employee['name'],
                'employee_code' => $employee['employee_code'],
                'reason' => in_array($employee['id'], $scheduledUserIds, true) ? 'Di luar jam shift' : 'Tidak dijadwalkan',
            ])
            ->values();

        return response()->json([
            'data' => [
                'branch_id' => $branchId,
                'at' => $now->toIso8601String(),
                'on_duty' => $rows,
                'off_duty' => $off,
            ],
        ]);
    }

    /** Rekap jadwal vs shift POS aktual (untuk laporan). */
    public function report(Request $request): JsonResponse
    {
        $this->authorizeSchedule($request);

        $data = $request->validate([
            'date_from' => ['required', 'date'],
            'date_to' => ['required', 'date'],
        ]);

        $branchId = $this->branchId($request);

        $scheduled = ShiftSchedule::query()
            ->with(['user:id,name,employee_code', 'workShift:id,name'])
            ->where('branch_id', $branchId)
            ->where('status', 'scheduled')
            ->whereBetween('date', [$data['date_from'], $data['date_to']])
            ->get();

        $actual = DB::table('shifts')
            ->where('branch_id', $branchId)
            ->whereBetween(DB::raw('opened_at::date'), [$data['date_from'], $data['date_to']])
            ->get(['user_id', 'status', 'opened_at', 'closed_at', 'opening_float', 'expected_cash', 'counted_cash', 'difference']);

        $rows = $scheduled->map(function (ShiftSchedule $row) use ($actual) {
            $date = $row->date?->toDateString();
            $match = $actual->first(
                fn ($shift) => (int) $shift->user_id === (int) $row->user_id
                    && Carbon::parse($shift->opened_at)->toDateString() === $date,
            );

            return [
                'date' => $date,
                'user_id' => $row->user_id,
                'name' => $row->user?->name,
                'employee_code' => $row->user?->employee_code,
                'shift' => $row->workShift?->name,
                'actual_status' => $match?->status,
                'opened_at' => $match?->opened_at,
                'difference' => (int) ($match?->difference ?? 0),
            ];
        })->values();

        return response()->json(['data' => $rows]);
    }

    private function branchId(Request $request): int
    {
        $branchId = (int) ($request->integer('branch_id') ?: $request->user()->branch_id);

        if ($branchId === 0) {
            $branchId = (int) DB::table('branches')->orderBy('id')->value('id');
        }

        abort_unless(BranchScope::canAccessBranch($request->user(), $branchId), 403);

        return $branchId;
    }

    /** @return list<array{id:int,name:string,employee_code:?string,roles:list<string>}> */
    private function employees(int $branchId): array
    {
        return User::query()
            ->where('branch_id', $branchId)
            ->where('is_active', true)
            ->whereHas('roles', fn ($query) => $query->whereIn('name', ['kasir', 'waiter', 'branch_manager']))
            ->with('roles:id,name')
            ->orderBy('name')
            ->get(['id', 'name', 'employee_code'])
            ->map(fn (User $user) => [
                'id' => $user->id,
                'name' => $user->name,
                'employee_code' => $user->employee_code,
                'roles' => $user->roles->pluck('name')->values()->all(),
            ])
            ->all();
    }
}
