<?php

use App\Modules\Pos\Controllers\VoucherAdminController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Admin extra routes (voucher & promo)
|--------------------------------------------------------------------------
| BELUM didaftarkan di bootstrap/app.php. Untuk mengaktifkan, tambahkan
| di `then:` bootstrap/app.php:
|
|   Route::middleware('api')
|       ->prefix('api')
|       ->group(base_path('routes/admin-extra.php'));
|
| Permission `promo.manage` (fallback `menu.manage`) dicek di controller.
*/

Route::middleware(['auth:sanctum', 'ability:admin'])->group(function () {
    Route::get('vouchers', [VoucherAdminController::class, 'index']);
    Route::post('vouchers', [VoucherAdminController::class, 'store']);
    Route::patch('vouchers/{voucher}', [VoucherAdminController::class, 'update']);
    Route::delete('vouchers/{voucher}', [VoucherAdminController::class, 'destroy']);

    Route::get('promos', [VoucherAdminController::class, 'promos']);
});
