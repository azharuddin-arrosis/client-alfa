<?php

namespace App\Modules\Purchase\Services;

use App\Models\User;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\StockService;
use App\Modules\Purchase\Models\GoodsReceipt;
use App\Modules\Purchase\Models\PurchaseOrder;
use Illuminate\Support\Facades\DB;

/**
 * Penerimaan barang (GRN PO maupun DSD).
 *
 * Setiap baris menambah stok lewat StockService::mutate (event append-only)
 * dan memperbarui HPP moving average item pada transaksi yang sama.
 */
class GoodsReceiptService
{
    public function __construct(private readonly StockService $stock)
    {
    }

    /**
     * @param  array{
     *   branch_id:int, warehouse_id:int, supplier_id?:int|null, type:string,
     *   purchase_order_id?:int|null, received_at:string, note?:string|null, photo_path?:string|null,
     *   items:list<array{inventory_item_id:int, qty:numeric, unit_cost:int, expiry_date?:string|null}>
     * }  $data
     */
    public function receive(User $user, array $data): GoodsReceipt
    {
        return DB::transaction(function () use ($user, $data) {
            $warehouse = Warehouse::findOrFail($data['warehouse_id']);
            $receipt = GoodsReceipt::create([
                'code' => $this->nextCode(),
                'purchase_order_id' => $data['purchase_order_id'] ?? null,
                'branch_id' => $data['branch_id'],
                'warehouse_id' => $warehouse->id,
                'supplier_id' => $data['supplier_id'] ?? null,
                'type' => $data['type'],
                'received_at' => $data['received_at'],
                'received_by' => $user->id,
                'note' => $data['note'] ?? null,
                'photo_path' => $data['photo_path'] ?? null,
            ]);

            foreach ($data['items'] as $line) {
                $item = InventoryItem::findOrFail($line['inventory_item_id']);
                $qty = (string) $line['qty'];
                $unitCost = (int) ($line['unit_cost'] ?? 0);

                $beforeQty = $this->stock->currentQty($warehouse, $item);

                $receipt->items()->create([
                    'inventory_item_id' => $item->id,
                    'qty' => $qty,
                    'unit_cost' => $unitCost,
                    'expiry_date' => $line['expiry_date'] ?? null,
                ]);

                $this->stock->mutate(
                    $warehouse,
                    $item,
                    'grn_in',
                    $qty,
                    unitCost: $unitCost,
                    reference: $receipt,
                    note: 'Penerimaan '.$receipt->code,
                    user: $user,
                );

                $this->updateMovingAverage($item, $beforeQty, $qty, $unitCost);
                $this->updateBranchCost($warehouse->branch_id, $item, $beforeQty, $qty, $unitCost);
            }

            $receipt->load('items.item', 'supplier', 'warehouse');

            return $receipt;
        });
    }

    /**
     * HPP per cabang: rata-rata bergerak khusus cabang penerima.
     */
    private function updateBranchCost(int $branchId, InventoryItem $item, string $beforeQty, string $inQty, int $inCost): void
    {
        $before = (float) $beforeQty;
        $incoming = (float) $inQty;

        if ($incoming <= 0 || $inCost <= 0) {
            return;
        }

        $cost = \App\Modules\Inventory\Models\InventoryItemCost::firstOrNew([
            'branch_id' => $branchId,
            'inventory_item_id' => $item->id,
        ]);

        $prevCost = (float) ($cost->average_cost ?: $item->average_cost);
        $total = $before + $incoming;

        $cost->average_cost = (int) round((($before * $prevCost) + ($incoming * $inCost)) / $total);
        $cost->save();
    }

    /**
     * Update HPP rata-rata bergerak setelah stok masuk.
     */
    private function updateMovingAverage(InventoryItem $item, string $beforeQty, string $inQty, int $inCost): void
    {
        $before = (float) $beforeQty;
        $incoming = (float) $inQty;

        if ($incoming <= 0) {
            return;
        }

        $totalQty = $before + $incoming;
        $value = $before * (float) $item->average_cost + $incoming * (float) $inCost;

        $item->average_cost = (int) round($value / $totalQty);
        $item->save();
    }

    /**
     * Terapkan qty diterima ke baris PO dan tutup PO bila seluruh baris terpenuhi.
     *
     * @param  list<array{inventory_item_id:int, qty:numeric}>  $lines
     */
    public function applyToPurchaseOrder(PurchaseOrder $order, array $lines): void
    {
        foreach ($lines as $line) {
            $order->items()
                ->where('inventory_item_id', $line['inventory_item_id'])
                ->increment('received_qty', $line['qty']);
        }

        $remaining = $order->items()->get()->contains(
            fn ($item) => (float) $item->received_qty + 0.0001 < (float) $item->qty
        );

        $order->status = $remaining ? 'approved' : 'received';
        $order->save();
    }

    private function nextCode(): string
    {
        $prefix = 'GRN-'.now()->format('Ymd').'-';
        $count = GoodsReceipt::withoutGlobalScopes()->where('code', 'like', $prefix.'%')->count();

        return $prefix.str_pad((string) ($count + 1), 4, '0', STR_PAD_LEFT);
    }
}
