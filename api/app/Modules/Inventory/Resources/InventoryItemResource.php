<?php

namespace App\Modules\Inventory\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Modules\Inventory\Models\InventoryItem */
class InventoryItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'category_id' => $this->category_id,
            'category' => $this->whenLoaded('category', fn () => $this->category?->name),
            'base_uom' => $this->base_uom,
            'yield_pct' => $this->yield_pct,
            'shelf_life_days' => $this->shelf_life_days,
            'min_stock' => $this->min_stock,
            'average_cost' => $this->average_cost,
            'is_active' => $this->is_active,
            'uoms' => $this->whenLoaded('uoms', fn () => $this->uoms->map(fn ($uom) => [
                'uom' => $uom->uom,
                'factor' => $uom->factor,
                'is_base' => $uom->is_base,
            ])),
        ];
    }
}
