<?php

namespace App\Modules\Attendance\Services;

use App\Models\User;
use App\Modules\Attendance\Models\Attendance;
use App\Modules\Attendance\Models\AttendanceQrToken;
use App\Modules\Branch\Models\Branch;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AttendanceService
{
    private const DEFAULT_METHODS = ['pin', 'qr', 'gps'];

    /**
     * Catat absensi masuk/keluar.
     *
     * @param  array{method:string, pin?:string|null, qr_token?:string|null, lat?:float|string|null, lng?:float|string|null, accuracy?:float|string|null, device?:string|null, type?:string|null}  $data
     */
    public function clock(User $user, array $data): Attendance
    {
        $branchId = (int) ($user->branch_id ?? 0);

        if ($branchId === 0) {
            throw ValidationException::withMessages([
                'method' => ['User belum terhubung ke cabang mana pun.'],
            ]);
        }

        $method = (string) $data['method'];
        $allowed = $this->allowedMethods($branchId);

        if (! in_array($method, $allowed, true)) {
            throw ValidationException::withMessages([
                'method' => ["Metode absensi '{$method}' tidak diaktifkan untuk cabang ini."],
            ]);
        }

        $lat = null;
        $lng = null;
        $accuracy = null;
        $sourceRef = null;

        if ($method === 'pin') {
            $pin = (string) ($data['pin'] ?? '');

            if ($pin === '' || ! $user->verifyPin($pin)) {
                throw ValidationException::withMessages(['pin' => ['PIN absensi salah.']]);
            }
        } elseif ($method === 'qr') {
            $token = (string) ($data['qr_token'] ?? '');
            $qrToken = AttendanceQrToken::withoutGlobalScopes()
                ->where('token', $token)
                ->where('branch_id', $branchId)
                ->first();

            if (! $qrToken || $qrToken->expires_at->isPast()) {
                throw ValidationException::withMessages(['qr_token' => ['Token QR tidak valid atau sudah kedaluwarsa.']]);
            }

            $sourceRef = $qrToken->token;
        } elseif ($method === 'gps') {
            $lat = $data['lat'] ?? null;
            $lng = $data['lng'] ?? null;

            if ($lat === null || $lng === null) {
                throw ValidationException::withMessages(['lat' => ['Absensi GPS wajib menyertakan lat dan lng.']]);
            }

            $lat = (float) $lat;
            $lng = (float) $lng;
            $accuracyInput = $data['accuracy'] ?? null;
            $accuracy = $accuracyInput !== null && $accuracyInput !== '' ? (float) $accuracyInput : null;

            $this->assertWithinRadius($branchId, $lat, $lng);
        }

        return Attendance::create([
            'branch_id' => $branchId,
            'user_id' => $user->id,
            'type' => $this->resolveType($user, $data['type'] ?? null),
            'method' => $method,
            'at' => now(),
            'lat' => $lat,
            'lng' => $lng,
            'accuracy' => $accuracy,
            'device' => $data['device'] ?? null,
            'source_ref' => $sourceRef,
            'created_at' => now(),
        ]);
    }

    /** Token QR absensi untuk satu cabang, berlaku 5 menit. */
    public function createQrToken(User $creator, ?int $branchId = null): AttendanceQrToken
    {
        $branchId ??= (int) ($creator->branch_id ?? 0);

        $ttl = max(1, (int) $this->setting(
            'attendance.qr_ttl_minutes',
            config('resto.attendance.qr_ttl_minutes', 5),
            $branchId,
        ));

        return AttendanceQrToken::create([
            'branch_id' => $branchId,
            'token' => Str::random(32),
            'expires_at' => now()->addMinutes($ttl),
            'created_by' => $creator->id,
        ]);
    }

    private function resolveType(User $user, ?string $explicit): string
    {
        if (in_array($explicit, ['in', 'out'], true)) {
            return $explicit;
        }

        $last = Attendance::withoutGlobalScopes()
            ->where('user_id', $user->id)
            ->whereDate('at', now()->toDateString())
            ->orderByDesc('at')
            ->first();

        return $last?->type === 'in' ? 'out' : 'in';
    }

    private function assertWithinRadius(int $branchId, float $lat, float $lng): void
    {
        $branch = Branch::withoutGlobalScopes()->find($branchId);
        $branchLat = $branch?->getAttribute('lat');
        $branchLng = $branch?->getAttribute('lng');

        // Cabang belum punya koordinat → terima dan catat saja.
        if ($branchLat === null || $branchLng === null) {
            return;
        }

        $radius = (int) $this->setting(
            'attendance.gps_radius_m',
            config('resto.attendance.gps_radius_m', 150),
            $branchId,
        );
        $radius = max(0, $radius);

        $distance = $this->distanceMeters((float) $branchLat, (float) $branchLng, $lat, $lng);

        if ($distance > $radius) {
            throw ValidationException::withMessages([
                'lat' => ["Lokasi absensi di luar radius cabang (".round($distance)." m > {$radius} m)."],
            ]);
        }
    }

    private function distanceMeters(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $earth = 6371000;
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);

        $a = sin($dLat / 2) ** 2
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;

        return $earth * 2 * atan2(sqrt($a), sqrt(1 - $a));
    }

    /** @return list<string> */
    private function allowedMethods(int $branchId): array
    {
        $value = $this->setting('attendance.methods', self::DEFAULT_METHODS, $branchId);

        if (is_string($value)) {
            $value = array_map('trim', explode(',', $value));
        }

        if (! is_array($value)) {
            return self::DEFAULT_METHODS;
        }

        $methods = array_values(array_filter(
            array_map('strval', $value),
            fn (string $method) => in_array($method, self::DEFAULT_METHODS, true),
        ));

        return $methods === [] ? self::DEFAULT_METHODS : $methods;
    }

    private function setting(string $key, mixed $default, ?int $branchId = null): mixed
    {
        $class = 'App\\Modules\\Crm\\Services\\SettingService';

        if (! class_exists($class)) {
            return $default;
        }

        try {
            $value = app($class)->get($key, $default, $branchId);
        } catch (\Throwable) {
            return $default;
        }

        if (is_string($value)) {
            $decoded = json_decode($value, true);

            if (json_last_error() === JSON_ERROR_NONE) {
                return $decoded;
            }
        }

        return $value ?? $default;
    }
}
