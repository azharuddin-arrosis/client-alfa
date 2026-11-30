<?php

namespace App\Modules\Menu\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class MenuVariantGroup extends Model
{
    protected $fillable = [
        'menu_item_id', 'name', 'required', 'min_select', 'max_select', 'sort_order', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'required' => 'boolean',
            'min_select' => 'integer',
            'max_select' => 'integer',
            'sort_order' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function menuItem(): BelongsTo
    {
        return $this->belongsTo(MenuItem::class);
    }

    public function options(): HasMany
    {
        return $this->hasMany(MenuVariantOption::class, 'group_id')->orderBy('sort_order');
    }
}
