<?php

use App\Modules\Security\Controllers\SecurityController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Security routes (sesi & audit)
|--------------------------------------------------------------------------
| Didaftarkan lewat loop di bootstrap/app.php. Semua endpoint butuh
| permission `settings.manage` (owner/admin).
*/

Route::middleware('auth:sanctum')->group(function () {
    Route::get('security/overview', [SecurityController::class, 'overview']);
    Route::delete('security/sessions/{token}', [SecurityController::class, 'revoke']);
    Route::post('security/sessions/revoke', [SecurityController::class, 'revokeAll']);
});
