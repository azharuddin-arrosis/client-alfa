<?php

namespace App\Modules\Inventory\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Modules\Inventory\Models\StockLevel */
class StockLevelResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'warehouse_id' => $this->warehouse_id,
            'item_id' => $this->item_id,
            'code' => $this->item?->code,
            'name' => $this->item?->name,
            'base_uom' => $this->item?->base_uom,
            'min_stock' => $this->item?->min_stock,
            'qty' => $this->qty,
            'low_stock' => $this->item
                ? bccomp((string) $this->qty, (string) $this->item->min_stock, 3) <= 0
                : false,
        ];
    }
}
