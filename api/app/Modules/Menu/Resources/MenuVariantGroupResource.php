<?php

namespace App\Modules\Menu\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Modules\Menu\Models\MenuVariantGroup */
class MenuVariantGroupResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'menu_item_id' => $this->menu_item_id,
            'name' => $this->name,
            'required' => (bool) $this->required,
            'min_select' => $this->min_select,
            'max_select' => $this->max_select,
            'sort_order' => $this->sort_order,
            'is_active' => (bool) $this->is_active,
            'options' => MenuVariantOptionResource::collection($this->whenLoaded('options'))->resolve(),
        ];
    }
}
