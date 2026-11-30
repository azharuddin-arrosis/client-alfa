<?php

namespace App\Modules\Auth\Policies;

use App\Models\User;
use App\Modules\Branch\Support\BranchScope;

class UserPolicy
{
    /**
     * Read access follows `user.manage` (owner, area, branch manager, finance).
     */
    public function viewAny(User $user): bool
    {
        return $user->can('user.manage');
    }

    public function view(User $user, User $target): bool
    {
        if (! $this->viewAny($user)) {
            return false;
        }

        return BranchScope::canAccessBranch($user, $target->branch_id);
    }

    /**
     * Only owner may mutate users; area/branch/finance are read-only.
     */
    public function create(User $user): bool
    {
        return $user->hasRole('owner') && $user->can('user.manage');
    }

    public function update(User $user, User $target): bool
    {
        return $this->create($user);
    }

    public function delete(User $user, User $target): bool
    {
        return $this->create($user) && $user->id !== $target->id;
    }
}
