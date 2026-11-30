<?php

use App\Modules\Attendance\Controllers\AttendanceController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Absensi fleksibel — PIN / QR / GPS (Fase 3)
|--------------------------------------------------------------------------
| BELUM didaftarkan di bootstrap/app.php (sesuai pembagian kerja).
| Untuk mengaktifkan, tambahkan di `then:` bootstrap/app.php:
|
|   Route::middleware('api')
|       ->prefix('api')
|       ->group(base_path('routes/attendance.php'));
|
*/

Route::middleware(['auth:sanctum', 'ability:admin,pos,waiter,kds'])->group(function () {
    Route::post('attendance/clock', [AttendanceController::class, 'clock']);
    Route::get('attendance', [AttendanceController::class, 'index']);
    Route::post('attendance/qr-token', [AttendanceController::class, 'qrToken']);
});
