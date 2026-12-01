<?php

use App\Modules\Schedule\Controllers\ShiftScheduleController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    Route::get('work-shifts', [ShiftScheduleController::class, 'shifts']);
    Route::get('shift-schedules', [ShiftScheduleController::class, 'index']);
    Route::get('shift-schedules/now', [ShiftScheduleController::class, 'now']);
    Route::get('shift-schedules/report', [ShiftScheduleController::class, 'report']);
    Route::post('shift-schedules', [ShiftScheduleController::class, 'store']);
    Route::delete('shift-schedules/{schedule}', [ShiftScheduleController::class, 'destroy']);
});
