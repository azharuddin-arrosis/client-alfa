<?php

use App\Modules\Auth\Controllers\AuthController;
use App\Modules\Auth\Controllers\UserController;
use App\Modules\Branch\Controllers\BranchController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::get('/health', function () {
    $db = 'ok';

    try {
        DB::select('select 1');
    } catch (Throwable $e) {
        $db = 'error';
    }

    return response()->json([
        'status' => $db === 'ok' ? 'ok' : 'degraded',
        'app' => config('app.name'),
        'env' => app()->environment(),
        'database' => $db,
        'time' => now()->toIso8601String(),
    ]);
});

Route::prefix('auth')->group(function () {
    Route::post('login', [AuthController::class, 'login'])->middleware('throttle:5,15');

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);
        Route::post('pin/verify', [AuthController::class, 'verifyPin'])->middleware('throttle:10,1');
    });
});

Route::middleware('auth:sanctum')->group(function () {
    Route::get('branches', [BranchController::class, 'index']);
    Route::apiResource('users', UserController::class)->only(['index', 'store', 'update']);
});
