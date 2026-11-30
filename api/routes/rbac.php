<?php

use App\Modules\Auth\Controllers\RbacController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| RBAC admin routes (role & permission)
|--------------------------------------------------------------------------
| BELUM didaftarkan di bootstrap/app.php. Untuk mengaktifkan, tambahkan di
| `then:` bootstrap/app.php:
|
|   Route::middleware('api')
|       ->prefix('api')
|       ->group(base_path('routes/rbac.php'));
|
| Permission `user.manage` dicek di dalam controller.
*/

Route::middleware(['auth:sanctum', 'ability:admin'])->prefix('rbac')->group(function () {
    Route::get('roles', [RbacController::class, 'roles']);
    Route::post('roles', [RbacController::class, 'storeRole']);
    Route::patch('roles/{role}', [RbacController::class, 'updateRole']);
    Route::delete('roles/{role}', [RbacController::class, 'destroyRole']);

    Route::get('permissions', [RbacController::class, 'permissions']);
    Route::get('matrix', [RbacController::class, 'matrix']);

    Route::get('users/{user}', [RbacController::class, 'user']);
    Route::put('users/{user}/roles', [RbacController::class, 'updateUserRoles']);
});
