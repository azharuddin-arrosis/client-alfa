<?php

namespace App\Modules\Inventory\Services;

use App\Models\User;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Models\Recipe;
use App\Modules\Inventory\Models\StockDeduction;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Pos\Models\Order;
use App\Modules\Pos\Models\OrderItem;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Potong stok otomatis saat order `paid` berdasarkan resep (dasar atau varian).
 *
 * - Resep dipilih per item: jika varian punya resep sendiri → pakai itu, kalau tidak → resep dasar.
 * - Qty resep diskalakan / yield lalu dikali qty terjual.
 * - Stok dipotong di gudang cabang order, boleh minus (POS tidak boleh terblokir).
 * - Idempoten: satu order hanya diproses sekali (tabel stock_deductions).
 */
class DeductionService
{
    public function __construct(private readonly StockService $stock)
    {
    }

    public function deductForOrder(Order $order): void
    {
        if (StockDeduction::where('order_id', $order->id)->exists()) {
            return;
        }

        $warehouse = Warehouse::query()
            ->where('branch_id', $order->branch_id)
            ->where('is_active', true)
            ->orderBy('id')
            ->first();

        if (! $warehouse) {
            $this->record($order, 'failed', [], 'Gudang cabang belum ada');

            return;
        }

        $order->loadMissing('items');
        $lines = [];
        $user = $order->user;

        DB::transaction(function () use ($order, $warehouse, &$lines, $user) {
            /** @var OrderItem $orderItem */
            foreach ($order->items as $orderItem) {
                if (! $orderItem->menu_item_id) {
                    continue;
                }

                $recipe = $this->resolveRecipe($orderItem);

                if (! $recipe) {
                    continue;
                }

                $recipe->loadMissing('items.item.uoms');
                $yield = max(0.001, (float) $recipe->yield_qty);

                foreach ($recipe->items as $line) {
                    $item = $line->item;

                    if (! $item) {
                        continue;
                    }

                    $factor = $this->factor($line->uom, $item);
                    $qty = ((float) $line->qty * $factor * $orderItem->qty) / $yield;
                    $qty = round($qty, 3);

                    if ($qty <= 0) {
                        continue;
                    }

                    $this->stock->mutate(
                        $warehouse,
                        $item,
                        'stock_out',
                        -1 * $qty,
                        unitCost: (int) $item->average_cost,
                        reference: $orderItem,
                        note: 'Auto-deduction '.$order->code,
                        user: $user,
                        allowNegative: true,
                    );

                    $lines[] = [
                        'inventory_item_id' => $item->id,
                        'qty' => $qty,
                        'order_item_id' => $orderItem->id,
                    ];
                }
            }
        });

        $this->record($order, 'done', $lines);
    }

    private function resolveRecipe(OrderItem $orderItem): ?Recipe
    {
        $optionIds = collect($orderItem->variant_summary ?? [])
            ->pluck('option_id')
            ->filter()
            ->values()
            ->all();

        if ($optionIds !== []) {
            $variantRecipe = Recipe::query()
                ->where('menu_item_id', $orderItem->menu_item_id)
                ->whereIn('variant_option_id', $optionIds)
                ->where('is_active', true)
                ->first();

            if ($variantRecipe) {
                return $variantRecipe;
            }
        }

        return Recipe::query()
            ->where('menu_item_id', $orderItem->menu_item_id)
            ->whereNull('variant_option_id')
            ->where('is_active', true)
            ->first();
    }

    private function factor(string $uom, InventoryItem $item): float
    {
        if ($uom === $item->base_uom) {
            return 1.0;
        }

        $match = $item->uoms->firstWhere('uom', $uom);

        return $match ? (float) $match->factor : 1.0;
    }

    private function record(Order $order, string $status, array $lines, ?string $note = null): void
    {
        StockDeduction::updateOrCreate(
            ['order_id' => $order->id],
            [
                'branch_id' => $order->branch_id,
                'status' => $status,
                'lines' => $lines,
                'note' => $note,
            ],
        );
    }
}
