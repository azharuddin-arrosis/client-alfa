<?php

use App\Modules\Report\Controllers\DashboardController;
use App\Modules\Report\Controllers\OutletReportController;
use App\Modules\Report\Controllers\SalesReportController;
use App\Modules\Report\Controllers\ServiceReportController;
use App\Modules\Report\Controllers\ShiftReportController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Report routes
|--------------------------------------------------------------------------
| BELUM didaftarkan di bootstrap/app.php. Untuk mengaktifkan, tambahkan
| di `then:` bootstrap/app.php:
|
|   Route::middleware('api')
|       ->prefix('api')
|       ->group(base_path('routes/reports.php'));
|
| Otorisasi data-level (branch scope) + permission `report.sales`
| ditangani di controller/service.
*/

Route::middleware('auth:sanctum')->group(function () {
    Route::get('reports/dashboard', [DashboardController::class, 'summary']);
    Route::get('reports/sales', [SalesReportController::class, 'sales']);
    Route::get('reports/top-products', [SalesReportController::class, 'topProducts']);
    Route::get('reports/peak-hours', [SalesReportController::class, 'peakHours']);

    Route::get('reports/service-level', [ServiceReportController::class, 'serviceLevel']);
    Route::get('reports/waiter-performance', [ServiceReportController::class, 'waiterPerformance']);

    Route::get('reports/shifts', [ShiftReportController::class, 'index']);
    Route::get('reports/outlets', [OutletReportController::class, 'index']);
});
