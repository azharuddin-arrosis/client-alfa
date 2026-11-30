<?php

use App\Modules\Crm\Controllers\CustomerController;
use App\Modules\Crm\Controllers\LoyaltyController;
use App\Modules\Crm\Controllers\OtpController;
use App\Modules\Crm\Controllers\SettingController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| CRM routes (Fase 3)
|--------------------------------------------------------------------------
| BELUM didaftarkan di bootstrap/app.php (sesuai pembagian kerja).
| Untuk mengaktifkan, tambahkan di `then:` bootstrap/app.php:
|
|   Route::middleware('api')
|       ->prefix('api')
|       ->group(base_path('routes/crm.php'));
|
*/

Route::middleware(['auth:sanctum', 'ability:admin,pos'])->group(function () {
    Route::get('customers', [CustomerController::class, 'index']);
    Route::post('customers', [CustomerController::class, 'store']);
    Route::get('customers/{customer}', [CustomerController::class, 'show']);
    Route::patch('customers/{customer}', [CustomerController::class, 'update']);

    Route::post('loyalty/earn', [LoyaltyController::class, 'earn']);
    Route::post('loyalty/redeem', [LoyaltyController::class, 'redeem']);

    Route::get('settings', [SettingController::class, 'index']);
    Route::put('settings', [SettingController::class, 'update']);

    Route::post('otp/request', [OtpController::class, 'request']);
    Route::post('otp/verify', [OtpController::class, 'verify']);
});
