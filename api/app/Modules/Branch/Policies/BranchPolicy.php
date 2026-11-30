<?php

namespace App\Modules\Branch\Policies;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Support\BranchScope;

class BranchPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasAnyRole(['owner', 'area_manager']);
    }

    public function view(User $user, Branch $branch): bool
    {
        return $this->viewAny($user)
            && BranchScope::canAccessBranch($user, $branch->id);
    }
}
