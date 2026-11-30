<?php

use App\Modules\Auth\Controllers\AuthController;
use App\Modules\Auth\Controllers\UserController;
use App\Modules\Branch\Controllers\BranchController;
use App\Modules\Branch\Controllers\DiningTableController;
use App\Modules\Menu\Controllers\MenuCategoryController;
use App\Modules\Menu\Controllers\MenuImageController;
use App\Modules\Menu\Controllers\MenuItemController;
use App\Modules\Inventory\Controllers\InventoryCategoryController;
use App\Modules\Inventory\Controllers\InventoryItemController;
use App\Modules\Inventory\Controllers\StockController;
use App\Modules\Inventory\Controllers\StockMutationController;
use App\Modules\Inventory\Controllers\WarehouseController;
use App\Modules\Pos\Controllers\CatalogController;
use App\Modules\Pos\Controllers\OrderController;
use App\Modules\Auth\Controllers\UserBranchController;
use App\Modules\Pos\Controllers\PosDeviceAdminController;
use App\Modules\Pos\Controllers\PosDeviceController;
use App\Modules\Pos\Controllers\PosShiftController;
use App\Modules\Pos\Controllers\ServiceController;
use App\Modules\Pos\Controllers\ShiftController;
use App\Modules\Pos\Controllers\VoucherController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::get('/health', function () {
    $db = 'ok';

    try {
        DB::select('select 1');
    } catch (Throwable $e) {
        $db = 'error';
    }

    return response()->json([
        'status' => $db === 'ok' ? 'ok' : 'degraded',
        'app' => config('app.name'),
        'env' => app()->environment(),
        'database' => $db,
        'time' => now()->toIso8601String(),
    ]);
});

Route::prefix('auth')->group(function () {
    Route::post('login', [AuthController::class, 'login'])->middleware('throttle:5,15');

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);
        Route::post('pin/verify', [AuthController::class, 'verifyPin'])->middleware('throttle:10,1');
    });
});

// =====================================================================
// POS/WAITER/KDS — aktivasi perangkat & sesi staf (tanpa login email)
// =====================================================================
Route::prefix('pos')->group(function () {
    Route::post('devices/activate', [PosDeviceController::class, 'activate']);

    Route::middleware(\App\Http\Middleware\EnsurePosDevice::class)->group(function () {
        Route::get('shift-users', [PosDeviceController::class, 'shiftUsers']);
        Route::post('shifts/open', [PosShiftController::class, 'open'])->middleware('throttle:10,1');
        Route::post('shifts/{shift}/handover', [PosShiftController::class, 'handover'])->middleware('throttle:10,1');
        Route::post('waiter/session/open', [PosShiftController::class, 'waiterOpen'])->middleware('throttle:10,1');
        Route::post('kds/session/open', [PosShiftController::class, 'kdsOpen'])->middleware('throttle:10,1');
    });
});

// =====================================================================
// ADMIN (back-office) — token ability: admin
// =====================================================================
// Sesi KDS: tutup tugas (presensi keluar)
Route::middleware(['auth:sanctum', 'ability:kds,admin'])->group(function () {
    Route::post('pos/kds/session/end', [PosShiftController::class, 'kdsEnd']);
});

Route::middleware(['auth:sanctum', 'abilities:admin'])->group(function () {
    Route::get('branches', [BranchController::class, 'index']);
    Route::post('branches', [BranchController::class, 'store']);
    Route::patch('branches/{branch}', [BranchController::class, 'update']);

    Route::get('branches/{branch}/tables', [DiningTableController::class, 'index']);
    Route::post('branches/{branch}/tables', [DiningTableController::class, 'store']);
    Route::patch('tables/{table}', [DiningTableController::class, 'update']);
    Route::delete('tables/{table}', [DiningTableController::class, 'destroy']);

    Route::get('menu/categories', [MenuCategoryController::class, 'index']);
    Route::post('menu/categories', [MenuCategoryController::class, 'store']);
    Route::patch('menu/categories/{menuCategory}', [MenuCategoryController::class, 'update']);
    Route::delete('menu/categories/{menuCategory}', [MenuCategoryController::class, 'destroy']);

    Route::get('menu/items', [MenuItemController::class, 'index']);
    Route::get('menu/items/{menuItem}', [MenuItemController::class, 'show']);
    Route::post('menu/items', [MenuItemController::class, 'store']);
    Route::patch('menu/items/{menuItem}/availability', [MenuItemController::class, 'updateAvailability']);
    Route::post('menu/items/{menuItem}/images', [MenuImageController::class, 'store']);
    Route::delete('menu/images/{image}', [MenuImageController::class, 'destroy']);
    Route::patch('menu/images/{image}/primary', [MenuImageController::class, 'setPrimary']);
    Route::patch('menu/items/{menuItem}', [MenuItemController::class, 'update']);
    Route::delete('menu/items/{menuItem}', [MenuItemController::class, 'destroy']);
    Route::patch('menu/items/{menuItem}/restore', [MenuItemController::class, 'restore']);

    Route::apiResource('users', UserController::class)->only(['index', 'store', 'update']);
    Route::get('users/{user}/branches', [UserBranchController::class, 'index']);
    Route::put('users/{user}/branches', [UserBranchController::class, 'update']);

    Route::get('pos-devices', [PosDeviceAdminController::class, 'index']);
    Route::post('pos-devices', [PosDeviceAdminController::class, 'store']);
    Route::patch('pos-devices/{posDevice}', [PosDeviceAdminController::class, 'update']);
    Route::post('pos-devices/{posDevice}/regenerate', [PosDeviceAdminController::class, 'regenerate']);
    Route::post('pos-devices/{posDevice}/revoke', [PosDeviceAdminController::class, 'revoke']);
    Route::delete('pos-devices/{posDevice}', [PosDeviceAdminController::class, 'destroy']);

    Route::get('inventory/items', [InventoryItemController::class, 'index']);
    Route::get('inventory/items/{item}', [InventoryItemController::class, 'show']);
    Route::post('inventory/items', [InventoryItemController::class, 'store']);
    Route::patch('inventory/items/{item}', [InventoryItemController::class, 'update']);

    Route::get('inventory/categories', [InventoryCategoryController::class, 'index']);
    Route::post('inventory/categories', [InventoryCategoryController::class, 'store']);
    Route::patch('inventory/categories/{category}', [InventoryCategoryController::class, 'update']);

    Route::get('inventory/warehouses', [WarehouseController::class, 'index']);
    Route::post('inventory/warehouses', [WarehouseController::class, 'store']);

    Route::get('inventory/stock', [StockController::class, 'index']);
    Route::post('inventory/stock/adjust', [StockController::class, 'adjust']);
    Route::post('inventory/stock/waste', [StockController::class, 'waste']);

    Route::get('inventory/mutations', [StockMutationController::class, 'index']);
});

// =====================================================================
// OPERASIONAL (POS & waiter) — token ability: pos / waiter / admin
// =====================================================================
Route::middleware(['auth:sanctum', 'ability:pos,admin,waiter'])->group(function () {
    Route::get('pos/catalog', [CatalogController::class, 'index']);

    Route::get('shifts/current', [ShiftController::class, 'current']);
    Route::post('shifts', [ShiftController::class, 'store']);
    Route::get('shifts/{shift}', [ShiftController::class, 'show']);
    Route::post('shifts/{shift}/cash-movements', [ShiftController::class, 'cashMovement']);
    Route::post('shifts/{shift}/close', [ShiftController::class, 'close']);

    Route::get('orders', [OrderController::class, 'index']);
    Route::post('orders', [OrderController::class, 'store']);
    Route::get('orders/{order}', [OrderController::class, 'show']);
    Route::post('orders/{order}/payments', [OrderController::class, 'pay']);
    Route::post('orders/{order}/void', [OrderController::class, 'void']);

    Route::get('service/ready', [ServiceController::class, 'ready']);
    Route::get('service/history', [ServiceController::class, 'history']);
    Route::patch('service/items/{orderItem}/served', [ServiceController::class, 'served']);

    Route::post('vouchers/check', [VoucherController::class, 'check']);
});
