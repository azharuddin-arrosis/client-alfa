<?php

namespace App\Modules\Menu\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MenuVariantOption extends Model
{
    protected $fillable = [
        'group_id', 'name', 'price_delta', 'is_default', 'sort_order', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'price_delta' => 'integer',
            'is_default' => 'boolean',
            'sort_order' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function group(): BelongsTo
    {
        return $this->belongsTo(MenuVariantGroup::class, 'group_id');
    }
}
