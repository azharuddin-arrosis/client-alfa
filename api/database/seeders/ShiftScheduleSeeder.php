<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Schedule\Models\ShiftSchedule;
use App\Modules\Schedule\Models\WorkShift;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

/**
 * Jadwal kasir contoh: 3 shift × 8 jam (24 jam) dengan rotasi karyawan.
 * Pagi 08–16, Siang 16–24, Malam 00–08. Sisa karyawan otomatis OFF.
 */
class ShiftScheduleSeeder extends Seeder
{
    private const TEMPLATES = [
        ['name' => 'Pagi', 'start' => '08:00:00', 'end' => '16:00:00', 'midnight' => false],
        ['name' => 'Siang', 'start' => '16:00:00', 'end' => '00:00:00', 'midnight' => true],
        ['name' => 'Malam', 'start' => '00:00:00', 'end' => '08:00:00', 'midnight' => false],
    ];

    public function run(): void
    {
        foreach (Branch::withoutGlobalScopes()->get() as $branch) {
            $shifts = collect(self::TEMPLATES)->map(fn (array $template) => WorkShift::updateOrCreate(
                ['branch_id' => $branch->id, 'name' => $template['name']],
                [
                    'start_time' => $template['start'],
                    'end_time' => $template['end'],
                    'crosses_midnight' => $template['midnight'],
                    'is_active' => true,
                ],
            ))->values();

            $employees = User::query()
                ->where('branch_id', $branch->id)
                ->where('is_active', true)
                ->whereHas('roles', fn ($query) => $query->whereIn('name', ['kasir', 'waiter', 'branch_manager']))
                ->orderBy('name')
                ->get(['id']);

            if ($employees->isEmpty()) {
                continue;
            }

            $start = Carbon::today()->subDays(7);
            for ($day = 0; $day < 15; $day++) {
                $date = $start->copy()->addDays($day);

                foreach ($employees as $index => $employee) {
                    $slot = (($index - $day) % count($employees) + count($employees)) % count($employees);
                    $shiftIndex = $slot < 3 ? $slot : null;

                    ShiftSchedule::updateOrCreate(
                        ['user_id' => $employee->id, 'date' => $date->toDateString()],
                        [
                            'branch_id' => $branch->id,
                            'work_shift_id' => $shiftIndex === null ? null : $shifts[$shiftIndex]->id,
                            'status' => $shiftIndex === null ? 'off' : 'scheduled',
                            'note' => null,
                        ],
                    );
                }
            }
        }
    }
}
