<?php

use App\Modules\PublicOrder\Controllers\PublicMenuController;
use App\Modules\PublicOrder\Controllers\PublicOrderController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Public ordering — menu & order tanpa login (Fase 3)
|--------------------------------------------------------------------------
| BELUM didaftarkan di bootstrap/app.php (sesuai pembagian kerja).
| Untuk mengaktifkan, tambahkan di `then:` bootstrap/app.php:
|
|   Route::middleware('api')
|       ->prefix('api')
|       ->group(base_path('routes/public.php'));
|
*/

Route::prefix('public')->group(function () {
    Route::get('menu', [PublicMenuController::class, 'index']);
    Route::post('orders', [PublicOrderController::class, 'store'])->middleware('throttle:30,1');
    Route::get('orders/{token}', [PublicOrderController::class, 'show']);
});
