<?php

namespace App\Modules\Inventory\Services;

use App\Modules\Inventory\Models\Recipe;
use App\Modules\Inventory\Models\RecipeItem;

/**
 * HPP resep = Σ(qty × average_cost) + wastage, dibagi yield batch.
 * Qty dikonversi ke satuan dasar item lewat tabel uom item (factor).
 */
class RecipeCostService
{
    /**
     * @return array{
     *     hpp: float,
     *     food_cost_pct: float|null,
     *     margin: float,
     *     price: int,
     *     batch_cost: float,
     *     yield_qty: float,
     *     lines: list<array{item_id:int, base_qty:float, unit_cost:int, line_cost:float}>
     * }
     */
    public function costing(Recipe $recipe, ?int $branchId = null): array
    {
        $recipe->loadMissing('items.item.uoms', 'menuItem');

        $branchCosts = $branchId
            ? \App\Modules\Inventory\Models\InventoryItemCost::query()
                ->where('branch_id', $branchId)
                ->pluck('average_cost', 'inventory_item_id')
            : collect();

        $batchCost = 0.0;
        $lines = [];

        /** @var RecipeItem $line */
        foreach ($recipe->items as $line) {
            $item = $line->item;

            if (! $item) {
                continue;
            }

            $factor = $this->factor($line->uom, $item);
            $baseQty = (float) $line->qty * $factor;
            // HPP per cabang: pakai harga rata-rata cabang bila ada.
            $unitCost = (int) ($branchCosts[$item->id] ?? $item->average_cost);
            $wastage = 1 + ((float) $line->wastage_pct / 100);
            $lineCost = $baseQty * $unitCost * $wastage;

            $batchCost += $lineCost;
            $lines[] = [
                'item_id' => $item->id,
                'base_qty' => round($baseQty, 3),
                'unit_cost' => $unitCost,
                'line_cost' => round($lineCost, 2),
            ];
        }

        $yield = max(0.001, (float) $recipe->yield_qty);
        $hpp = $batchCost / $yield;
        $price = (int) ($recipe->menuItem?->effectivePrice() ?? 0);

        return [
            'hpp' => round($hpp, 2),
            'food_cost_pct' => $price > 0 ? round($hpp / $price * 100, 2) : null,
            'margin' => round($price - $hpp, 2),
            'price' => $price,
            'batch_cost' => round($batchCost, 2),
            'yield_qty' => $yield,
            'lines' => $lines,
        ];
    }

    private function factor(string $uom, \App\Modules\Inventory\Models\InventoryItem $item): float
    {
        if ($uom === $item->base_uom) {
            return 1.0;
        }

        $match = $item->uoms->firstWhere('uom', $uom);

        return $match ? (float) $match->factor : 1.0;
    }
}
