<?php

namespace App\Modules\Pos\Services;

use App\Models\User;
use Illuminate\Validation\ValidationException;

class PinService
{
    /**
     * Otorisasi aksi sensitif (void, diskon manual, buka laci) memakai PIN manager.
     */
    public function approve(string $pin, ?int $branchId): User
    {
        $candidates = User::query()
            ->whereNotNull('pin_hash')
            ->where('is_active', true)
            ->when($branchId, fn ($query) => $query->where(function ($inner) use ($branchId) {
                $inner->whereNull('branch_id')->orWhere('branch_id', $branchId);
            }))
            ->get();

        $approver = $candidates->first(fn (User $user) => $user->verifyPin($pin));

        if (! $approver) {
            throw ValidationException::withMessages([
                'approval_pin' => ['PIN persetujuan salah.'],
            ]);
        }

        if (! $approver->hasAnyRole(['owner', 'area_manager', 'branch_manager'])) {
            throw ValidationException::withMessages([
                'approval_pin' => ['PIN bukan milik manager yang berwenang.'],
            ]);
        }

        return $approver;
    }
}
