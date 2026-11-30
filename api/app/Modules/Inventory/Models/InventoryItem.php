<?php

namespace App\Modules\Inventory\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InventoryItem extends Model
{
    protected $fillable = [
        'code',
        'name',
        'category_id',
        'base_uom',
        'yield_pct',
        'shelf_life_days',
        'min_stock',
        'average_cost',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'yield_pct' => 'decimal:2',
            'min_stock' => 'decimal:3',
            'average_cost' => 'integer',
            'shelf_life_days' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(InventoryCategory::class, 'category_id');
    }

    public function uoms(): HasMany
    {
        return $this->hasMany(InventoryItemUom::class, 'item_id');
    }

    public function stockLevels(): HasMany
    {
        return $this->hasMany(StockLevel::class, 'item_id');
    }

    public function mutations(): HasMany
    {
        return $this->hasMany(StockMutation::class, 'item_id');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }
}
