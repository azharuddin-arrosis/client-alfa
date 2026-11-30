<?php

namespace App\Modules\Purchase\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Modules\Purchase\Models\GoodsReceipt */
class GoodsReceiptResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'purchase_order_id' => $this->purchase_order_id,
            'branch_id' => $this->branch_id,
            'warehouse_id' => $this->warehouse_id,
            'warehouse' => $this->whenLoaded('warehouse', fn () => [
                'id' => $this->warehouse?->id,
                'name' => $this->warehouse?->name,
            ]),
            'supplier_id' => $this->supplier_id,
            'supplier' => $this->whenLoaded('supplier', fn () => [
                'id' => $this->supplier?->id,
                'name' => $this->supplier?->name,
            ]),
            'type' => $this->type,
            'received_at' => $this->received_at?->toIso8601String(),
            'received_by' => $this->received_by,
            'note' => $this->note,
            'photo_path' => $this->photo_path,
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item) => [
                'id' => $item->id,
                'inventory_item_id' => $item->inventory_item_id,
                'item' => [
                    'name' => $item->item?->name,
                    'base_uom' => $item->item?->base_uom,
                ],
                'qty' => (float) $item->qty,
                'unit_cost' => $item->unit_cost,
                'expiry_date' => $item->expiry_date?->toDateString(),
            ])),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
