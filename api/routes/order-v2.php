<?php

use App\Modules\Menu\Controllers\MenuVariantController;
use App\Modules\Pos\Controllers\OrderController;
use App\Modules\Pos\Controllers\SplitController;
use App\Modules\Pos\Controllers\TableSessionController;
use Illuminate\Support\Facades\Route;

/*
| Order v2: varian menu, split/merge bill, split payment, table session, order events.
|
| File ini SENGAJA tidak didaftarkan oleh agent pemilik modul. Setelah migration
| dijalankan, daftarkan di bootstrap/app.php:
|
|   ->withRouting(
|       web: ...,
|       api: ...,
|       commands: ...,
|       health: '/up',
|       then: function () {
|           Route::middleware('api')->prefix('api')->group(base_path('routes/order-v2.php'));
|       },
|   )
|
| Lihat api/docs/order-v2.md.
*/

Route::middleware(['auth:sanctum', 'ability:pos,admin,waiter'])->group(function () {
    // Varian menu
    Route::get('menu/items/{item}/variant-groups', [MenuVariantController::class, 'index']);
    Route::post('menu/items/{item}/variant-groups', [MenuVariantController::class, 'storeGroup']);
    Route::patch('menu/variant-groups/{group}', [MenuVariantController::class, 'updateGroup']);
    Route::delete('menu/variant-groups/{group}', [MenuVariantController::class, 'destroyGroup']);
    Route::post('menu/variant-groups/{group}/options', [MenuVariantController::class, 'storeOption']);
    Route::patch('menu/variant-options/{option}', [MenuVariantController::class, 'updateOption']);
    Route::delete('menu/variant-options/{option}', [MenuVariantController::class, 'destroyOption']);

    // Split & merge bill
    Route::post('orders/{order}/split', [SplitController::class, 'split']);
    Route::post('orders/{order}/merge', [SplitController::class, 'merge']);
    Route::get('orders/{order}/splits', [OrderController::class, 'splits']);
    Route::get('orders/{order}/events', [OrderController::class, 'events']);

    // Table session
    Route::post('table-sessions', [TableSessionController::class, 'store']);
    Route::post('table-sessions/{tableSession}/close', [TableSessionController::class, 'close']);
});
