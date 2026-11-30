<?php

namespace App\Modules\Transfer\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Modules\Transfer\Models\StockTransfer */
class StockTransferResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'from_branch_id' => $this->from_branch_id,
            'to_branch_id' => $this->to_branch_id,
            'from_branch' => $this->whenLoaded('fromBranch', fn () => $this->fromBranch?->name),
            'to_branch' => $this->whenLoaded('toBranch', fn () => $this->toBranch?->name),
            'status' => $this->status,
            'requested_by' => $this->requested_by,
            'approved_by' => $this->approved_by,
            'sent_at' => $this->sent_at?->toIso8601String(),
            'received_at' => $this->received_at?->toIso8601String(),
            'note' => $this->note,
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item) => [
                'id' => $item->id,
                'inventory_item_id' => $item->inventory_item_id,
                'item' => [
                    'name' => $item->item?->name,
                    'base_uom' => $item->item?->base_uom,
                ],
                'qty' => (float) $item->qty,
                'unit_cost' => $item->unit_cost,
                'received_qty' => (float) $item->received_qty,
            ])),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
