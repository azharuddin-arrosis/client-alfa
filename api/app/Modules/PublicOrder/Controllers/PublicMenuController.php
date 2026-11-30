<?php

namespace App\Modules\PublicOrder\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Menu\Models\MenuCategory;
use App\Modules\Menu\Models\MenuItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicMenuController extends Controller
{
    /**
     * Menu publik satu cabang. Tanpa autentikasi.
     * Hanya item yang tersedia & di-assign ke cabang tersebut.
     */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'table' => ['nullable', 'string', 'max:20'],
        ]);

        $branchId = (int) $data['branch_id'];
        $hasVariants = method_exists(MenuItem::class, 'variantGroups');

        $categories = MenuCategory::query()
            ->where('is_active', true)
            ->with(['items' => function ($query) use ($branchId, $hasVariants) {
                $query
                    ->where('is_available', true)
                    ->whereHas('branches', fn ($branchQuery) => $branchQuery
                        ->where('branches.id', $branchId)
                        ->where('menu_item_branches.is_available', true))
                    ->with('images')
                    ->orderBy('name');

                if ($hasVariants) {
                    $query->with('variantGroups.options');
                }
            }])
            ->orderBy('sort_order')
            ->get();

        return response()->json([
            'data' => $categories
                ->filter(fn (MenuCategory $category) => $category->items->isNotEmpty())
                ->map(fn (MenuCategory $category) => [
                    'id' => $category->id,
                    'name' => $category->name,
                    'items' => $category->items->map(fn (MenuItem $item) => $this->itemPayload($item, $hasVariants))->values(),
                ])
                ->values(),
        ]);
    }

    /** @return array<string, mixed> */
    private function itemPayload(MenuItem $item, bool $hasVariants): array
    {
        $variants = [];

        if ($hasVariants && $item->relationLoaded('variantGroups')) {
            $variants = $item->variantGroups
                ->filter(fn ($group) => (bool) $group->is_active)
                ->map(fn ($group) => [
                    'id' => $group->id,
                    'name' => $group->name,
                    'required' => (bool) $group->required,
                    'min_select' => (int) $group->min_select,
                    'max_select' => (int) $group->max_select,
                    'options' => $group->options
                        ->filter(fn ($option) => (bool) $option->is_active)
                        ->map(fn ($option) => [
                            'id' => $option->id,
                            'name' => $option->name,
                            'price_delta' => (int) $option->price_delta,
                            'is_default' => (bool) $option->is_default,
                        ])->values(),
                ])->values();
        }

        return [
            'id' => $item->id,
            'name' => $item->name,
            'description' => $item->description,
            'price' => (int) $item->price,
            'price_final' => $item->effectivePrice(),
            'promo_label' => $item->promoPrice() !== null ? $item->promo_label : null,
            'is_bestseller' => (bool) $item->is_bestseller,
            'image' => $item->primaryImage()?->url ?? $item->image,
            'variants' => $variants,
        ];
    }
}
