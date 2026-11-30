<?php

namespace App\Modules\Inventory\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Models\Recipe;
use App\Modules\Inventory\Models\RecipeItem;
use App\Modules\Inventory\Resources\RecipeResource;
use App\Modules\Inventory\Services\RecipeCostService;
use App\Modules\Menu\Models\MenuItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;


class RecipeController extends Controller
{
    public function __construct(private readonly RecipeCostService $costing)
    {
    }

    public function index(Request $request)
    {
        abort_unless($request->user()->can('menu.read'), 403);

        $recipes = Recipe::query()
            ->with('menuItem', 'items.item.uoms', 'variantOption')
            ->when($request->integer('menu_item_id'), fn ($query, $id) => $query->where('menu_item_id', $id))
            ->when($request->has('variant_option_id'), fn ($query) => $query->where('variant_option_id', $request->integer('variant_option_id') ?: null))
            ->when($request->has('is_active'), fn ($query) => $query->where('is_active', $request->boolean('is_active')))
            ->orderByDesc('updated_at')
            ->get();

        return response()->json([
            'data' => RecipeResource::collection($recipes)->resolve(),
        ]);
    }

    public function show(Request $request, Recipe $recipe): RecipeResource
    {
        abort_unless($request->user()->can('menu.read'), 403);

        return new RecipeResource($recipe->load('menuItem', 'items.item.uoms', 'variantOption'));
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('recipe.manage'), 403);

        $data = $request->validate([
            'menu_item_id' => ['required', 'integer', 'exists:menu_items,id'],
            'variant_option_id' => ['nullable', 'integer', 'exists:menu_variant_options,id'],
            'name' => ['nullable', 'string', 'max:120'],
            'yield_qty' => ['sometimes', 'numeric', 'gt:0'],
            'yield_uom' => ['sometimes', 'string', 'max:10'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $variantOptionId = $data['variant_option_id'] ?? null;

        $exists = Recipe::query()
            ->where('menu_item_id', $data['menu_item_id'])
            ->where('variant_option_id', $variantOptionId)
            ->exists();

        if ($exists) {
            throw ValidationException::withMessages([
                'variant_option_id' => [
                    $variantOptionId
                        ? 'Varian ini sudah punya resep.'
                        : 'Menu ini sudah punya resep dasar.',
                ],
            ]);
        }

        $menuItem = MenuItem::findOrFail($data['menu_item_id']);

        $recipe = Recipe::create([
            'menu_item_id' => $menuItem->id,
            'variant_option_id' => $variantOptionId,
            'name' => $data['name'] ?? $menuItem->name,
            'yield_qty' => $data['yield_qty'] ?? 1,
            'yield_uom' => $data['yield_uom'] ?? 'porsi',
            'is_active' => $data['is_active'] ?? true,
        ]);

        $this->syncHasRecipe($menuItem);

        return (new RecipeResource($recipe->load('menuItem', 'items.item.uoms')))
            ->response()
            ->setStatusCode(201);
    }

    public function update(Request $request, Recipe $recipe): RecipeResource
    {
        abort_unless($request->user()->can('recipe.manage'), 403);

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'yield_qty' => ['sometimes', 'numeric', 'gt:0'],
            'yield_uom' => ['sometimes', 'string', 'max:10'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $recipe->update($data);
        $this->syncHasRecipe($recipe->menuItem);

        return new RecipeResource($recipe->load('menuItem', 'items.item.uoms', 'variantOption'));
    }

    public function destroy(Request $request, Recipe $recipe): JsonResponse
    {
        abort_unless($request->user()->can('recipe.manage'), 403);

        $menuItem = $recipe->menuItem;
        $recipe->delete();

        if ($menuItem) {
            $this->syncHasRecipe($menuItem);
        }

        return response()->json(['deleted' => true]);
    }

    public function storeItem(Request $request, Recipe $recipe): JsonResponse
    {
        abort_unless($request->user()->can('recipe.manage'), 403);

        $data = $request->validate([
            'inventory_item_id' => ['required', 'integer', 'exists:inventory_items,id'],
            'qty' => ['required', 'numeric', 'gt:0'],
            'uom' => ['required', 'string', 'max:10'],
            'wastage_pct' => ['sometimes', 'numeric', 'min:0', 'max:100'],
        ]);

        $item = $recipe->items()->create([
            'inventory_item_id' => $data['inventory_item_id'],
            'qty' => $data['qty'],
            'uom' => $data['uom'],
            'wastage_pct' => $data['wastage_pct'] ?? 0,
        ]);

        return response()->json([
            'data' => new RecipeResource($recipe->fresh()->load('menuItem', 'items.item.uoms')),
            'item_id' => $item->id,
        ], 201);
    }

    public function updateItem(Request $request, RecipeItem $recipeItem): RecipeResource
    {
        abort_unless($request->user()->can('recipe.manage'), 403);

        $data = $request->validate([
            'qty' => ['sometimes', 'numeric', 'gt:0'],
            'uom' => ['sometimes', 'string', 'max:10'],
            'wastage_pct' => ['sometimes', 'numeric', 'min:0', 'max:100'],
        ]);

        $recipeItem->update($data);

        return new RecipeResource($recipeItem->recipe->load('menuItem', 'items.item.uoms'));
    }

    public function destroyItem(Request $request, RecipeItem $recipeItem): JsonResponse
    {
        abort_unless($request->user()->can('recipe.manage'), 403);

        $recipeItem->delete();

        return response()->json(['deleted' => true]);
    }

    public function costing(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('menu.read'), 403);

        $data = $request->validate([
            'menu_item_id' => ['required', 'integer', 'exists:menu_items,id'],
            'variant_option_id' => ['nullable', 'integer', 'exists:menu_variant_options,id'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
        ]);

        $recipe = Recipe::with('menuItem', 'items.item.uoms')
            ->where('menu_item_id', $data['menu_item_id'])
            ->where('variant_option_id', $data['variant_option_id'] ?? null)
            ->first();

        if (! $recipe) {
            throw ValidationException::withMessages([
                'menu_item_id' => ['Menu ini belum punya resep.'],
            ]);
        }

        return response()->json([
            'data' => [
                'recipe_id' => $recipe->id,
                'branch_id' => $data['branch_id'] ?? null,
                'menu_item_id' => $recipe->menu_item_id,
                'menu_item' => [
                    'id' => $recipe->menuItem->id,
                    'name' => $recipe->menuItem->name,
                    'price' => $recipe->menuItem->price,
                    'effective_price' => $recipe->menuItem->effectivePrice(),
                ],
                ...$this->costing->costing($recipe),
            ],
        ]);
    }

    private function syncHasRecipe(?MenuItem $menuItem): void
    {
        if (! $menuItem) {
            return;
        }

        $menuItem->forceFill([
            'has_recipe' => $menuItem->recipe()->exists(),
        ])->saveQuietly();
    }
}
