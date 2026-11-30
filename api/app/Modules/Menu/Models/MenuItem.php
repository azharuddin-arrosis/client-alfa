<?php

namespace App\Modules\Menu\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class MenuItem extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'category_id', 'name', 'description', 'price', 'image',
        'promo_type', 'promo_value', 'promo_label', 'promo_start', 'promo_end',
        'is_available', 'is_bestseller', 'has_recipe',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'integer',
            'promo_value' => 'integer',
            'promo_start' => 'date',
            'promo_end' => 'date',
            'is_available' => 'boolean',
            'is_bestseller' => 'boolean',
            'has_recipe' => 'boolean',
        ];
    }

    public function recipe(): HasOne
    {
        return $this->hasOne(\App\Modules\Inventory\Models\Recipe::class, 'menu_item_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(MenuCategory::class, 'category_id');
    }

    public function branches(): BelongsToMany
    {
        return $this->belongsToMany(\App\Modules\Branch\Models\Branch::class, 'menu_item_branches')
            ->withPivot('is_available')
            ->withTimestamps();
    }

    /**
     * Saran add-on (nasi/minum/dessert) untuk item ini.
     */
    public function addons(): BelongsToMany
    {
        return $this->belongsToMany(
            self::class,
            'menu_item_addons',
            'menu_item_id',
            'addon_menu_item_id',
        )->withPivot('sort_order')->orderBy('menu_item_addons.sort_order');
    }

    /**
     * Grup varian (mis. "Ukuran", "Level Pedas") untuk item ini.
     */
    public function variantGroups(): HasMany
    {
        return $this->hasMany(MenuVariantGroup::class)->orderBy('sort_order');
    }

    public function images(): HasMany
    {
        return $this->hasMany(MenuItemImage::class)->orderByDesc('is_primary')->orderBy('sort_order');
    }

    public function primaryImage(): ?MenuItemImage
    {
        return $this->images->firstWhere('is_primary', true) ?? $this->images->first();
    }

    /**
     * Samakan kolom `image` (dipakai POS) dengan gambar utama.
     */
    public function syncPrimaryImagePath(): void
    {
        $primary = $this->images()->orderByDesc('is_primary')->orderBy('sort_order')->first();

        $this->forceFill(['image' => $primary?->url])->saveQuietly();
    }

    /**
     * Harga setelah promo bila promo sedang aktif (dalam periode).
     */
    public function promoPrice(): ?int
    {
        if (! $this->promo_type || $this->promo_value === null) {
            return null;
        }

        $today = now()->startOfDay();

        if ($this->promo_start && $today->lt($this->promo_start->startOfDay())) {
            return null;
        }

        if ($this->promo_end && $today->gt($this->promo_end->endOfDay())) {
            return null;
        }

        $value = $this->promo_type === 'percent'
            ? (int) round($this->price * (1 - $this->promo_value / 100))
            : $this->price - $this->promo_value;

        return max(0, $value);
    }

    public function effectivePrice(): int
    {
        return $this->promoPrice() ?? $this->price;
    }
}
