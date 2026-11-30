<?php

namespace App\Modules\Inventory\Resources;

use App\Modules\Inventory\Services\RecipeCostService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Modules\Inventory\Models\Recipe */
class RecipeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $branchId = $request->integer('branch_id') ?: null;
        $costing = app(RecipeCostService::class)->costing($this->resource, $branchId);

        return [
            'id' => $this->id,
            'menu_item_id' => $this->menu_item_id,
            'variant_option_id' => $this->variant_option_id,
            'variant_option' => $this->whenLoaded('variantOption', fn () => $this->variantOption?->name),
            'name' => $this->name,
            'yield_qty' => (float) $this->yield_qty,
            'yield_uom' => $this->yield_uom,
            'is_active' => $this->is_active,
            'menu_item' => $this->whenLoaded('menuItem', fn () => [
                'id' => $this->menuItem->id,
                'name' => $this->menuItem->name,
                'price' => $this->menuItem->price,
                'effective_price' => $this->menuItem->effectivePrice(),
            ]),
            'items' => $this->whenLoaded('items', fn () => $this->items->values()->map(fn ($item, $index) => [
                'id' => $item->id,
                'inventory_item_id' => $item->inventory_item_id,
                'name' => $item->item?->name,
                'code' => $item->item?->code,
                'base_uom' => $item->item?->base_uom,
                'average_cost' => (int) ($item->item?->average_cost ?? 0),
                'qty' => (float) $item->qty,
                'uom' => $item->uom,
                'wastage_pct' => (float) $item->wastage_pct,
                'line_cost' => $costing['lines'][$index]['line_cost'] ?? 0,
            ])->values()),
            'costing' => [
                'hpp' => $costing['hpp'],
                'food_cost_pct' => $costing['food_cost_pct'],
                'margin' => $costing['margin'],
                'price' => $costing['price'],
                'batch_cost' => $costing['batch_cost'],
            ],
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
