<?php

namespace App\Providers;

use App\Models\User;
use App\Modules\Auth\Policies\UserPolicy;
use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Policies\BranchPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::policy(Branch::class, BranchPolicy::class);
        Gate::policy(User::class, UserPolicy::class);
    }
}
