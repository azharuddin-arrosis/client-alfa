<?php

namespace App\Modules\Inventory\Models;

use App\Modules\Menu\Models\MenuItem;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Recipe extends Model
{
    protected $fillable = [
        'menu_item_id',
        'variant_option_id',
        'name',
        'yield_qty',
        'yield_uom',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'yield_qty' => 'decimal:3',
            'is_active' => 'boolean',
        ];
    }

    public function menuItem(): BelongsTo
    {
        return $this->belongsTo(MenuItem::class);
    }

    public function variantOption(): BelongsTo
    {
        return $this->belongsTo(\App\Modules\Menu\Models\MenuVariantOption::class, 'variant_option_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(RecipeItem::class);
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }
}
