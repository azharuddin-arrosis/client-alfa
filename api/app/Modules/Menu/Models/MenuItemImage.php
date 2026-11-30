<?php

namespace App\Modules\Menu\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MenuItemImage extends Model
{
    protected $fillable = ['menu_item_id', 'path', 'is_primary', 'sort_order'];

    protected function casts(): array
    {
        return ['is_primary' => 'boolean', 'sort_order' => 'integer'];
    }

    protected $appends = ['url'];

    public function menuItem(): BelongsTo
    {
        return $this->belongsTo(MenuItem::class);
    }

    public function getUrlAttribute(): string
    {
        if (str_starts_with($this->path, '/')) {
            return $this->path;
        }

        // URL relatif agar tetap benar di belakang proxy/dev server mana pun.
        return '/storage/'.$this->path;
    }
}
