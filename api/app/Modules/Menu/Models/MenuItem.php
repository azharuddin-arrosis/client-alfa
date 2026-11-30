<?php

namespace App\Modules\Menu\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MenuItem extends Model
{
    protected $fillable = [
        'category_id', 'name', 'description', 'price', 'image',
        'promo_type', 'promo_value', 'promo_label', 'promo_start', 'promo_end',
        'is_available', 'is_bestseller',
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
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(MenuCategory::class, 'category_id');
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
