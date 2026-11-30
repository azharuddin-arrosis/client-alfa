<?php

use App\Modules\Monitoring\Controllers\MonitoringController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Monitoring routes
|--------------------------------------------------------------------------
| BELUM didaftarkan di bootstrap/app.php. Untuk mengaktifkan, tambahkan
| di `then:` bootstrap/app.php:
|
|   Route::middleware('api')
|       ->prefix('api')
|       ->group(base_path('routes/monitoring.php'));
|
*/

Route::middleware('auth:sanctum')->group(function () {
    Route::get('monitoring/events', [MonitoringController::class, 'index']);
    Route::get('monitoring/stats', [MonitoringController::class, 'stats']);
    Route::delete('monitoring/events', [MonitoringController::class, 'destroy']);
});

// Publik / auth opsional: error dari klien PWA & POS.
Route::post('monitoring/client-errors', [MonitoringController::class, 'clientErrors']);
