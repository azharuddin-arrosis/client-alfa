<?php

namespace App\Modules\Menu\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Modules\Menu\Models\MenuItem */
class MenuItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'category_id' => $this->category_id,
            'category' => $this->whenLoaded('category', fn () => $this->category?->name),
            'name' => $this->name,
            'description' => $this->description,
            'price' => $this->price,
            'promo_type' => $this->promo_type,
            'promo_value' => $this->promo_value,
            'promo_label' => $this->promo_label,
            'promo_start' => $this->promo_start?->toDateString(),
            'promo_end' => $this->promo_end?->toDateString(),
            'promo_price' => $this->promoPrice(),
            'effective_price' => $this->effectivePrice(),
            'image' => $this->primaryImage()?->url ?? $this->image,
            'images' => $this->whenLoaded('images', fn () => $this->images->map(fn ($image) => [
                'id' => $image->id,
                'url' => $image->url,
                'is_primary' => $image->is_primary,
            ])->values()),
            'is_available' => $this->is_available,
            'branches' => $this->whenLoaded('branches', fn () => $this->branches->map(fn ($branch) => [
                'id' => $branch->id,
                'code' => $branch->code,
                'name' => $branch->name,
                'is_available' => (bool) $branch->pivot->is_available,
            ])->values()),
            'is_bestseller' => $this->is_bestseller,
            'variant_groups' => $this->whenLoaded('variantGroups', fn () => MenuVariantGroupResource::collection(
                $this->variantGroups->where('is_active', true)->values()
            )->resolve()),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
