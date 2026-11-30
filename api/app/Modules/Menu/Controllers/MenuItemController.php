<?php

namespace App\Modules\Menu\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Menu\Models\MenuItem;
use App\Modules\Menu\Resources\MenuItemResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class MenuItemController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user()->can('menu.read'), 403);

        $items = MenuItem::query()
            ->with('category')
            ->when($request->integer('category_id'), fn ($query, $id) => $query->where('category_id', $id))
            ->when($request->has('available'), fn ($query) => $query->where('is_available', $request->boolean('available')))
            ->when($request->string('q')->toString(), fn ($query, $q) => $query->where('name', 'ilike', "%{$q}%"))
            ->orderBy('category_id')
            ->orderBy('name')
            ->get();

        return MenuItemResource::collection($items);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $item = MenuItem::create($this->validated($request));

        return (new MenuItemResource($item->load('category')))->response()->setStatusCode(201);
    }

    public function update(Request $request, MenuItem $menuItem): MenuItemResource
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $menuItem->update($this->validated($request, $menuItem));

        return new MenuItemResource($menuItem->load('category'));
    }

    public function updateAvailability(Request $request, MenuItem $menuItem): MenuItemResource
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $data = $request->validate(['is_available' => ['required', 'boolean']]);

        $menuItem->update($data);

        return new MenuItemResource($menuItem->load('category'));
    }

    public function destroy(Request $request, MenuItem $menuItem): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $menuItem->delete();

        return response()->json(null, 204);
    }

    private function validated(Request $request, ?MenuItem $item = null): array
    {
        return $request->validate([
            'category_id' => ['required', 'integer', Rule::exists('menu_categories', 'id')],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'price' => ['required', 'integer', 'min:0', 'max:100000000'],
            'image' => ['nullable', 'string', 'max:255'],
            'is_available' => ['sometimes', 'boolean'],
            'is_bestseller' => ['sometimes', 'boolean'],
        ]);
    }
}
