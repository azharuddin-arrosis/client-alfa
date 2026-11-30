<?php

namespace App\Modules\Inventory\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Modules\Inventory\Models\StockMutation */
class StockMutationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'warehouse_id' => $this->warehouse_id,
            'item_id' => $this->item_id,
            'type' => $this->type,
            'qty' => $this->qty,
            'qty_before' => $this->qty_before,
            'qty_after' => $this->qty_after,
            'unit_cost' => $this->unit_cost,
            'reference_type' => $this->reference_type,
            'reference_id' => $this->reference_id,
            'note' => $this->note,
            'user_id' => $this->user_id,
            'item' => [
                'name' => $this->item?->name,
                'base_uom' => $this->item?->base_uom,
            ],
            'warehouse' => [
                'name' => $this->warehouse?->name,
            ],
            'occurred_at' => $this->occurred_at?->toIso8601String(),
            'created_at' => $this->occurred_at?->toIso8601String(),
        ];
    }
}
