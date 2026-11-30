<?php

use App\Modules\Pos\Controllers\KitchenController;
use App\Modules\Pos\Controllers\TableController;
use Illuminate\Support\Facades\Route;

/*
| KDS (Kitchen Display) + floor plan meja.
|
| File ini SENGAJA tidak didaftarkan di bootstrap/app.php oleh agent pemilik modul ini.
| Cara mendaftarkan (setelah migration dijalankan):
|
|   ->withRouting(
|       web: ...,
|       api: ...,
|       commands: ...,
|       health: '/up',
|       then: fn (Router $router) => $router->middleware('api')
|           ->group(base_path('routes/pos-advanced.php')),
|   )
|
| Lihat docs/kds-floorplan.md.
*/

Route::middleware(['auth:sanctum', 'ability:kds,admin'])->group(function () {
    // KDS
    Route::get('kitchen/queue', [KitchenController::class, 'queue']);
    Route::patch('kitchen/items/{orderItem}', [KitchenController::class, 'advance']);

    // Floor plan
    Route::get('floor-plan', [TableController::class, 'index']);
    Route::patch('floor-plan/tables/{table}', [TableController::class, 'update']);
    Route::post('floor-plan/tables/{table}/occupy', [TableController::class, 'occupy']);
    Route::post('floor-plan/tables/{table}/release', [TableController::class, 'release']);
    Route::post('floor-plan/tables/{table}/clean', [TableController::class, 'clean']);
});
