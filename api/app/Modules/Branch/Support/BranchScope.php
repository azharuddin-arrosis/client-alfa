<?php

namespace App\Modules\Branch\Support;

use App\Models\User;
use App\Modules\Branch\Models\Branch;

/**
 * Resolves the branch ids a user may touch.
 *
 * - owner        => null (all branches)
 * - area_manager => branches sharing the area of the user's home branch
 * - everyone else => own branch only
 */
final class BranchScope
{
    /** @return list<int>|null null means "all branches" */
    public static function allowedBranchIds(?User $user): ?array
    {
        if (! $user) {
            return null;
        }

        if ($user->hasRole('owner')) {
            return null;
        }

        if ($user->hasRole('area_manager')) {
            $area = $user->branch?->area;

            if (! $area) {
                return [];
            }

            return Branch::withoutGlobalScopes()
                ->where('area', $area)
                ->pluck('id')
                ->all();
        }

        return $user->branch_id ? [(int) $user->branch_id] : [];
    }

    public static function canAccessBranch(?User $user, ?int $branchId): bool
    {
        $ids = self::allowedBranchIds($user);

        if ($ids === null) {
            return true;
        }

        return $branchId !== null && in_array($branchId, $ids, true);
    }
}
