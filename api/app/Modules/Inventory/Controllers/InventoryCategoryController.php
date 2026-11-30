<?php

namespace App\Modules\Inventory\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Models\InventoryCategory;
use App\Modules\Inventory\Resources\InventoryCategoryResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InventoryCategoryController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user()->can('stock.read'), 403);

        $categories = InventoryCategory::query()
            ->withCount('items')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return InventoryCategoryResource::collection($categories);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('stock.adjust'), 403);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:80', Rule::unique('inventory_categories', 'name')],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:999'],
        ]);

        $category = InventoryCategory::create($data);

        return (new InventoryCategoryResource($category->loadCount('items')))
            ->response()
            ->setStatusCode(201);
    }

    public function update(Request $request, InventoryCategory $category): InventoryCategoryResource
    {
        abort_unless($request->user()->can('stock.adjust'), 403);

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:80', Rule::unique('inventory_categories', 'name')->ignore($category->id)],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:999'],
        ]);

        $category->update($data);

        return new InventoryCategoryResource($category->loadCount('items'));
    }
}
