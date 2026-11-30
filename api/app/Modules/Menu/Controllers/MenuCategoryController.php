<?php

namespace App\Modules\Menu\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Menu\Models\MenuCategory;
use App\Modules\Menu\Resources\MenuCategoryResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class MenuCategoryController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user()->can('menu.read'), 403);

        $categories = MenuCategory::query()
            ->withCount('items')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return MenuCategoryResource::collection($categories);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:80', Rule::unique('menu_categories', 'name')],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:999'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $category = MenuCategory::create($data);

        return (new MenuCategoryResource($category))->response()->setStatusCode(201);
    }

    public function update(Request $request, MenuCategory $menuCategory): MenuCategoryResource
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:80', Rule::unique('menu_categories', 'name')->ignore($menuCategory->id)],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:999'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $menuCategory->update($data);

        return new MenuCategoryResource($menuCategory->loadCount('items'));
    }

    public function destroy(Request $request, MenuCategory $menuCategory): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        if ($menuCategory->items()->exists()) {
            return response()->json([
                'message' => 'Kategori masih dipakai menu. Pindahkan atau hapus menunya dulu.',
            ], 422);
        }

        $menuCategory->delete();

        return response()->json(null, 204);
    }
}
