<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Pos\Models\PosDevice;
use App\Modules\Pos\Models\Shift;
use App\Modules\Pos\Services\ShiftService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class PosShiftController extends Controller
{
    public function __construct(private readonly ShiftService $shifts)
    {
    }

    /**
     * Buka shift dari perangkat POS: pilih kasir (NIP/nama) + PIN + modal awal.
     * Mengembalikan token sesi kasir (Sanctum) untuk transaksi berikutnya.
     */
    public function open(Request $request): JsonResponse
    {
        $data = $request->validate([
            'employee_code' => ['required', 'string', 'max:40'],
            'pin' => ['required', 'string', 'max:10'],
            'opening_float' => ['required', 'integer', 'min:0', 'max:100000000'],
        ]);

        /** @var PosDevice $device */
        $device = $request->attributes->get('pos_device');
        abort_if($device->mode !== 'pos', 422, 'Perangkat ini bukan mode kasir.');
        $user = $this->resolveCashier($data['employee_code'], $data['pin'], $device);

        $openShift = Shift::query()
            ->where('user_id', $user->id)
            ->where('status', 'open')
            ->first();

        if ($openShift) {
            // Kembalikan 409 + detail shift supaya UI bisa menawarkan serah terima.
            return response()->json([
                'message' => 'Kasir ini masih punya shift terbuka. Tutup dulu shift sebelumnya (serah terima).',
                'code' => 'shift_open',
                'open_shift' => [
                    'id' => $openShift->id,
                    'user_name' => $user->name,
                    'opened_at' => $openShift->opened_at?->toIso8601String(),
                    'opening_float' => (int) $openShift->opening_float,
                    'expected_cash' => $this->shifts->expectedCash($openShift),
                ],
            ], 409);
        }

        $shift = Shift::create([
            'branch_id' => $device->branch_id,
            'device_id' => $device->id,
            'user_id' => $user->id,
            'status' => 'open',
            'opening_float' => $data['opening_float'],
            'opened_at' => now(),
        ]);

        $token = $user
            ->createToken(
                'pos-shift',
                ['pos'],
                now()->addMinutes((int) config('resto.auth.pos_ttl_minutes', 960)),
            )
            ->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'employee_code' => $user->employee_code,
                'branch_id' => $device->branch_id,
                'branch' => $device->branch?->name,
                'roles' => $user->getRoleNames()->values(),
                'permissions' => $user->getAllPermissions()->pluck('name')->values(),
            ],
            'data' => [
                'id' => $shift->id,
                'branch_id' => $shift->branch_id,
                'opening_float' => $shift->opening_float,
                'opened_at' => $shift->opened_at?->toIso8601String(),
                'status' => $shift->status,
                'branch_name' => $device->branch?->name,
                'service_rate' => (float) ($device->branch?->service_rate ?? 0),
                'tax_rate' => (float) ($device->branch?->tax_rate ?? 0),
                'rounding_to' => (int) ($device->branch?->rounding_to ?? 0),
            ],
        ], 201);
    }

    /**
     * Serah terima: tutup shift lama (blind close) lalu buka shift kasir pengganti.
     */
    public function handover(Request $request, Shift $shift): JsonResponse
    {
        /** @var PosDevice $device */
        $device = $request->attributes->get('pos_device');
        abort_if($shift->status !== 'open', 422, 'Shift sudah ditutup.');
        abort_if($shift->branch_id !== $device->branch_id, 403, 'Shift bukan milik perangkat ini.');

        $data = $request->validate([
            'counted_cash' => ['required', 'integer', 'min:0'],
            'employee_code' => ['required', 'string', 'max:40'],
            'pin' => ['required', 'string', 'max:10'],
            'opening_float' => ['required', 'integer', 'min:0'],
        ]);

        $expected = $this->shifts->expectedCash($shift);
        $shift->update([
            'status' => 'closed',
            'closed_at' => now(),
            'counted_cash' => $data['counted_cash'],
            'expected_cash' => $expected,
            'difference' => $data['counted_cash'] - $expected,
        ]);

        $user = $this->resolveCashier($data['employee_code'], $data['pin'], $device);

        $newShift = Shift::create([
            'branch_id' => $device->branch_id,
            'device_id' => $device->id,
            'user_id' => $user->id,
            'handover_from_shift_id' => $shift->id,
            'status' => 'open',
            'opening_float' => $data['opening_float'],
            'opened_at' => now(),
        ]);

        $token = $user
            ->createToken(
                'pos-shift',
                ['pos'],
                now()->addMinutes((int) config('resto.auth.pos_ttl_minutes', 960)),
            )
            ->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'employee_code' => $user->employee_code,
                'branch_id' => $device->branch_id,
                'branch' => $device->branch?->name,
                'roles' => $user->getRoleNames()->values(),
                'permissions' => $user->getAllPermissions()->pluck('name')->values(),
            ],
            'data' => [
                'id' => $newShift->id,
                'status' => 'open',
                'branch_name' => $device->branch?->name,
                'service_rate' => (float) ($device->branch?->service_rate ?? 0),
                'tax_rate' => (float) ($device->branch?->tax_rate ?? 0),
                'rounding_to' => (int) ($device->branch?->rounding_to ?? 0),
                'previous_shift' => [
                    'id' => $shift->id,
                    'expected_cash' => $expected,
                    'counted_cash' => $data['counted_cash'],
                    'difference' => $data['counted_cash'] - $expected,
                ],
            ],
        ], 201);
    }

    /**
     * Sesi waiter (handheld): tanpa float/base kas, token ability `waiter`.
     */
    public function waiterOpen(Request $request): JsonResponse
    {
        $data = $request->validate([
            'employee_code' => ['required', 'string', 'max:40'],
            'pin' => ['required', 'string', 'max:10'],
        ]);

        /** @var PosDevice $device */
        $device = $request->attributes->get('pos_device');
        abort_if($device->mode !== 'waiter', 422, 'Perangkat ini bukan mode waiter.');

        $user = $this->resolveCashier($data['employee_code'], $data['pin'], $device);

        if (! $user->hasAnyRole(['waiter', 'branch_manager', 'area_manager', 'owner'])) {
            throw ValidationException::withMessages([
                'employee_code' => ['Akun ini bukan pramusaji.'],
            ]);
        }

        $token = $user
            ->createToken(
                'waiter-session',
                ['waiter'],
                now()->addMinutes((int) config('resto.auth.waiter_ttl_minutes', 720)),
            )
            ->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'employee_code' => $user->employee_code,
                'branch_id' => $device->branch_id,
                'branch' => $device->branch?->name,
                'roles' => $user->getRoleNames()->values(),
                'permissions' => $user->getAllPermissions()->pluck('name')->values(),
            ],
        ], 201);
    }

    /**
     * Sesi KDS (layar dapur): token ability `kds`.
     */
    public function kdsOpen(Request $request): JsonResponse
    {
        $data = $request->validate([
            'employee_code' => ['required', 'string', 'max:40'],
            'pin' => ['required', 'string', 'max:10'],
        ]);

        /** @var PosDevice $device */
        $device = $request->attributes->get('pos_device');
        abort_if($device->mode !== 'kds', 422, 'Perangkat ini bukan mode KDS.');

        $user = $this->resolveCashier($data['employee_code'], $data['pin'], $device);

        if (! $user->hasAnyRole(['kitchen', 'branch_manager', 'area_manager', 'owner'])) {
            throw ValidationException::withMessages([
                'employee_code' => ['Akun ini bukan tim dapur.'],
            ]);
        }

        $this->recordPresence($user, $device, 'in');

        $token = $user
            ->createToken(
                'kds-session',
                ['kds'],
                now()->addMinutes((int) config('resto.auth.kds_ttl_minutes', 720)),
            )
            ->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'employee_code' => $user->employee_code,
                'branch_id' => $device->branch_id,
                'branch' => $device->branch?->name,
                'roles' => $user->getRoleNames()->values(),
                'permissions' => $user->getAllPermissions()->pluck('name')->values(),
            ],
        ], 201);
    }

    /**
     * Selesai tugas KDS: catat presensi keluar + cabut token sesi.
     */
    public function kdsEnd(Request $request): JsonResponse
    {
        /** @var PosDevice $device */
        $device = $request->attributes->get('pos_device') ?? null;
        $user = $request->user();

        $attendance = \App\Modules\Attendance\Models\Attendance::query()
            ->where('user_id', $user->id)
            ->whereDate('at', now())
            ->latest('at')
            ->first();

        if ($attendance && $attendance->type === 'in') {
            \App\Modules\Attendance\Models\Attendance::create([
                'branch_id' => $device?->branch_id ?? $user->branch_id,
                'user_id' => $user->id,
                'type' => 'out',
                'method' => 'pin',
                'at' => now(),
                'device' => $device?->name,
            ]);
        }

        $request->user()->currentAccessToken()?->delete();

        return response()->json(['ok' => true]);
    }

    private function recordPresence(User $user, PosDevice $device, string $type): void
    {
        \App\Modules\Attendance\Models\Attendance::create([
            'branch_id' => $device->branch_id,
            'user_id' => $user->id,
            'type' => $type,
            'method' => 'pin',
            'at' => now(),
            'device' => $device->name,
        ]);
    }

    private function resolveCashier(string $code, string $pin, PosDevice $device): User
    {
        $code = trim($code);

        $user = User::query()
            ->where('is_active', true)
            ->where(function ($query) use ($code) {
                $query->where('employee_code', $code)
                    ->orWhere('email', $code)
                    ->orWhere('name', $code);
            })
            ->first();

        if (! $user || ! $user->pin_hash || ! Hash::check($pin, $user->pin_hash)) {
            throw ValidationException::withMessages([
                'pin' => ['NIP/nama atau PIN salah.'],
            ]);
        }

        $allowed = $user->hasAnyRole(['owner', 'area_manager'])
            || $user->branches()->where('branches.id', $device->branch_id)->exists()
            || (int) $user->branch_id === (int) $device->branch_id;

        if (! $allowed) {
            throw ValidationException::withMessages([
                'employee_code' => ['Kasir tidak ditugaskan di cabang perangkat ini.'],
            ]);
        }

        return $user;
    }
}
