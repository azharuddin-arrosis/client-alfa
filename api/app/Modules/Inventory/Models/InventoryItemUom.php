<?php

namespace App\Modules\Inventory\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InventoryItemUom extends Model
{
    protected $fillable = ['item_id', 'uom', 'factor', 'is_base'];

    protected function casts(): array
    {
        return ['factor' => 'decimal:3', 'is_base' => 'boolean'];
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class, 'item_id');
    }
}
