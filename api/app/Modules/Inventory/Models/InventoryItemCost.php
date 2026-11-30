<?php

namespace App\Modules\Inventory\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Harga rata-rata bahan per cabang (hasil pembelian di cabang tersebut).
 */
class InventoryItemCost extends Model
{
    protected $fillable = ['branch_id', 'inventory_item_id', 'average_cost'];

    protected function casts(): array
    {
        return ['average_cost' => 'integer'];
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class, 'inventory_item_id');
    }
}
