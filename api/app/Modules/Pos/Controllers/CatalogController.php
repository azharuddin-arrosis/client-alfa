<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Menu\Models\MenuCategory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CatalogController extends Controller
{
    /**
     * Katalog menu yang siap dijual di satu cabang (harga promo sudah dihitung).
     */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
        ]);

        $branchId = (int) $data['branch_id'];

        $categories = MenuCategory::query()
            ->where('is_active', true)
            ->with(['items' => function ($query) use ($branchId) {
                $query
                    ->where('is_available', true)
                    ->whereHas('branches', fn ($branchQuery) => $branchQuery
                        ->where('branches.id', $branchId)
                        ->where('menu_item_branches.is_available', true))
                    ->with(['variantGroups.options' => fn ($variantQuery) => $variantQuery->where('is_active', true)])
                    ->with('images')
                    ->with(['addons' => function ($addonQuery) use ($branchId) {
                        $addonQuery
                            ->where('is_available', true)
                            ->whereHas('branches', fn ($branchQuery) => $branchQuery
                                ->where('branches.id', $branchId)
                                ->where('menu_item_branches.is_available', true));
                    }])
                    ->orderBy('name');
            }])
            ->orderBy('sort_order')
            ->get();

        return response()->json([
            'data' => $categories->map(fn (MenuCategory $category) => [
                'id' => $category->id,
                'name' => $category->name,
                'items' => $category->items->map(fn ($item) => [
                    'id' => $item->id,
                    'name' => $item->name,
                    'price' => $item->price,
                    'price_final' => $item->effectivePrice(),
                    'promo_label' => $item->promoPrice() !== null ? $item->promo_label : null,
                    'is_bestseller' => $item->is_bestseller,
                    'image' => $item->primaryImage()?->url ?? $item->image,
                    'images' => $item->images
                        ->map(fn ($image) => ['url' => $image->url, 'is_primary' => (bool) $image->is_primary])
                        ->values(),
                    'variant_groups' => $item->relationLoaded('variantGroups')
                        ? \App\Modules\Menu\Resources\MenuVariantGroupResource::collection($item->variantGroups)->resolve()
                        : [],
                    'addons' => $item->addons->map(fn ($addon) => [
                        'id' => $addon->id,
                        'name' => $addon->name,
                        'price' => $addon->effectivePrice(),
                        'image' => $addon->primaryImage()?->url ?? $addon->image,
                    ])->values(),
                ])->values(),
            ])->values(),
        ]);
    }
}
