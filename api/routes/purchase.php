<?php

use App\Modules\Purchase\Controllers\GoodsReceiptController;
use App\Modules\Purchase\Controllers\PurchaseOrderController;
use App\Modules\Purchase\Controllers\SupplierController;
use App\Modules\Transfer\Controllers\TransferController;
use Illuminate\Support\Facades\Route;

/*
 * Purchasing + transfer antar cabang.
 *
 * BELUM didaftarkan di bootstrap/app.php (lihat docs/purchase-transfer.md).
 * Saat siap, tambahkan 'purchase' ke daftar file pada closure withRouting().
 *
 * Semua route di bawah group admin: auth:sanctum + abilities:admin.
 */
Route::middleware(['auth:sanctum', 'abilities:admin'])->group(function () {
    Route::apiResource('suppliers', SupplierController::class);

    Route::apiResource('purchase-orders', PurchaseOrderController::class);
    Route::post('purchase-orders/{purchaseOrder}/submit', [PurchaseOrderController::class, 'submit']);
    Route::post('purchase-orders/{purchaseOrder}/approve', [PurchaseOrderController::class, 'approve']);
    Route::post('purchase-orders/{purchaseOrder}/receive', [PurchaseOrderController::class, 'receive']);
    Route::post('purchase-orders/{purchaseOrder}/cancel', [PurchaseOrderController::class, 'cancel']);

    Route::get('goods-receipts', [GoodsReceiptController::class, 'index']);
    Route::get('goods-receipts/{goodsReceipt}', [GoodsReceiptController::class, 'show']);
    Route::post('goods-receipts', [GoodsReceiptController::class, 'store']);

    Route::get('transfers', [TransferController::class, 'index']);
    Route::post('transfers', [TransferController::class, 'store']);
    Route::get('transfers/{transfer}', [TransferController::class, 'show']);
    Route::post('transfers/{transfer}/submit', [TransferController::class, 'submit']);
    Route::post('transfers/{transfer}/send', [TransferController::class, 'send']);
    Route::post('transfers/{transfer}/receive', [TransferController::class, 'receive']);
    Route::post('transfers/{transfer}/cancel', [TransferController::class, 'cancel']);
});
