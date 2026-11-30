<?php

use App\Modules\Inventory\Controllers\InventoryReportController;
use App\Modules\Inventory\Controllers\OpnameController;
use App\Modules\Inventory\Controllers\StaffMealController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Stock opname, staff meal & laporan inventory
|--------------------------------------------------------------------------
| BELUM didaftarkan di bootstrap/app.php. Untuk mengaktifkan, tambahkan
| 'opname' ke daftar file pada `then:` di `bootstrap/app.php`:
|
|   foreach ([..., 'opname'] as $file) { ... }
|
| atau eksplisit:
|
|   Route::middleware('api')
|       ->prefix('api')
|       ->group(base_path('routes/opname.php'));
|
| Otorisasi permission (`stock.opname`, `stock.waste`, `report.inventory`)
| ditangani di controller. Isolasi cabang via global scope BranchScoped.
*/

Route::middleware('auth:sanctum')->group(function () {
    Route::get('opnames', [OpnameController::class, 'index']);
    Route::post('opnames', [OpnameController::class, 'store']);
    Route::get('opnames/{opname}', [OpnameController::class, 'show']);
    Route::patch('opnames/{opname}', [OpnameController::class, 'update']);
    Route::post('opnames/{opname}/items', [OpnameController::class, 'storeItems']);
    Route::post('opnames/{opname}/submit', [OpnameController::class, 'submit']);
    Route::post('opnames/{opname}/approve', [OpnameController::class, 'approve']);
    Route::get('opnames/{opname}/variance', [OpnameController::class, 'variance']);

    Route::get('staff-meals', [StaffMealController::class, 'index']);
    Route::post('staff-meals', [StaffMealController::class, 'store']);

    Route::get('reports/inventory/valuation', [InventoryReportController::class, 'valuation']);
    Route::get('reports/inventory/low-stock', [InventoryReportController::class, 'lowStock']);
    Route::get('reports/inventory/mutations', [InventoryReportController::class, 'mutations']);
    Route::get('reports/inventory/variance', [InventoryReportController::class, 'variance']);
});
