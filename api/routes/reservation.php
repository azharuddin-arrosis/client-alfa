<?php

use App\Modules\Reservation\Controllers\ReservationController;
use App\Modules\Reservation\Controllers\WaitingListController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Reservasi & waiting list (Fase 3)
|--------------------------------------------------------------------------
| BELUM didaftarkan di bootstrap/app.php (sesuai pembagian kerja).
| Untuk mengaktifkan, tambahkan di `then:` bootstrap/app.php:
|
|   Route::middleware('api')
|       ->prefix('api')
|       ->group(base_path('routes/reservation.php'));
|
*/

Route::middleware(['auth:sanctum', 'ability:admin,pos'])->group(function () {
    Route::get('reservations', [ReservationController::class, 'index']);
    Route::post('reservations', [ReservationController::class, 'store']);
    Route::post('reservations/{reservation}/confirm', [ReservationController::class, 'confirm']);
    Route::post('reservations/{reservation}/deposit', [ReservationController::class, 'deposit']);
    Route::post('reservations/{reservation}/refund', [ReservationController::class, 'refund']);
    Route::post('reservations/{reservation}/seat', [ReservationController::class, 'seat']);
    Route::post('reservations/{reservation}/cancel', [ReservationController::class, 'cancel']);

    Route::get('waiting-list', [WaitingListController::class, 'index']);
    Route::post('waiting-list', [WaitingListController::class, 'store']);
    Route::post('waiting-list/{waitingList}/notify', [WaitingListController::class, 'notify']);
    Route::post('waiting-list/{waitingList}/seat', [WaitingListController::class, 'seat']);
    Route::post('waiting-list/{waitingList}/cancel', [WaitingListController::class, 'cancel']);
});
