<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Pos\Models\PosDevice;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class PosDeviceController extends Controller
{
    /**
     * Aktivasi perangkat: kode dari admin → token perangkat (disimpan klien).
     */
    public function activate(Request $request): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:20'],
            'name' => ['nullable', 'string', 'max:80'],
        ]);

        $device = PosDevice::query()
            ->where('code', strtoupper(trim($data['code'])))
            ->where('is_active', true)
            ->first();

        if (! $device) {
            return response()->json(['message' => 'Kode aktivasi tidak valid.'], 422);
        }

        $token = Str::random(48);

        $device->forceFill([
            'token_hash' => hash('sha256', $token),
            'activated_at' => now(),
            'last_seen_at' => now(),
            'name' => $data['name'] ?? $device->name,
        ])->save();

        $device->loadMissing('branch');

        return response()->json([
            'data' => [
                'token' => $token,
                'device' => [
                    'id' => $device->id,
                    'name' => $device->name,
                    'mode' => $device->mode,
                    'branch_id' => $device->branch_id,
                    'branch' => $device->branch?->name,
                    'branch_code' => $device->branch?->code,
                ],
            ],
        ]);
    }

    /**
     * Daftar kasir yang ditugaskan di cabang perangkat (untuk layar pilih kasir).
     */
    public function shiftUsers(Request $request): JsonResponse
    {
        /** @var PosDevice $device */
        $device = $request->attributes->get('pos_device');

        $users = \App\Models\User::query()
            ->where('is_active', true)
            ->whereNotNull('pin_hash')
            ->whereHas('roles', fn ($query) => $query->whereIn(
                'name',
                $device->mode === 'waiter'
                    ? ['waiter', 'branch_manager', 'area_manager', 'owner']
                    : ($device->mode === 'kds'
                        ? ['kitchen', 'branch_manager', 'area_manager', 'owner']
                        : ['kasir', 'branch_manager', 'area_manager', 'owner']),
            ))
            ->where(function ($query) use ($device) {
                $query->whereHas('branches', fn ($inner) => $inner->where('branches.id', $device->branch_id))
                    ->orWhereIn('users.branch_id', [$device->branch_id])
                    ->orWhereHas('roles', fn ($inner) => $inner->whereIn('name', ['owner', 'area_manager']));
            })
            ->with('roles:id,name')
            ->orderBy('name')
            ->get()
            ->map(fn ($user) => [
                'id' => $user->id,
                'name' => $user->name,
                'employee_code' => $user->employee_code,
                'roles' => $user->roles->pluck('name')->values(),
            ]);

        $device->loadMissing('branch');

        return response()->json([
            'data' => $users,
            'meta' => [
                'device' => $device->name,
                'branch_id' => $device->branch_id,
                'branch' => $device->branch?->name,
                'branch_code' => $device->branch?->code,
            ],
        ]);
    }
}
