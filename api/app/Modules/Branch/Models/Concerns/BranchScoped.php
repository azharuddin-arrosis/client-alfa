<?php

namespace App\Modules\Branch\Models\Concerns;

use App\Modules\Branch\Support\BranchScope;
use Illuminate\Database\Eloquent\Builder;

/**
 * Adds a global `branch_id` filter based on the authenticated user's scope.
 * Unauthenticated requests are not filtered (auth middleware still applies).
 */
trait BranchScoped
{
    public static function bootBranchScoped(): void
    {
        static::addGlobalScope('branch', function (Builder $builder) {
            $user = auth()->user();

            if (! $user) {
                return;
            }

            $ids = BranchScope::allowedBranchIds($user);

            if ($ids === null) {
                return;
            }

            $model = $builder->getModel();
            $builder->whereIn($model->getTable().'.'.$model->getBranchScopeColumn(), $ids);
        });
    }

    public function getBranchScopeColumn(): string
    {
        return 'branch_id';
    }
}
