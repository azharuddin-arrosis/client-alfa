<?php

namespace App\Modules\Menu\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Menu\Models\MenuItem;
use App\Modules\Menu\Models\MenuItemImage;
use App\Modules\Menu\Resources\MenuItemResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class MenuImageController extends Controller
{
    public function store(Request $request, MenuItem $menuItem): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $request->validate([
            'images' => ['required', 'array', 'max:8'],
            'images.*' => ['image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $hasPrimary = $menuItem->images()->where('is_primary', true)->exists();
        $order = (int) $menuItem->images()->max('sort_order');

        foreach ($request->file('images') as $index => $file) {
            $path = $file->store('menu-images', 'public');

            $menuItem->images()->create([
                'path' => $path,
                'is_primary' => ! $hasPrimary && $index === 0,
                'sort_order' => ++$order,
            ]);
        }

        $menuItem->load('images', 'category');

        if (! $hasPrimary) {
            $menuItem->syncPrimaryImagePath();
        }

        return response()->json(['data' => new MenuItemResource($menuItem)], 201);
    }

    public function destroy(Request $request, MenuItemImage $image): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $menuItem = $image->menuItem;

        if (! str_starts_with($image->path, '/')) {
            Storage::disk('public')->delete($image->path);
        }

        $wasPrimary = $image->is_primary;
        $image->delete();

        if ($wasPrimary) {
            $next = $menuItem->images()->orderBy('sort_order')->first();
            $next?->update(['is_primary' => true]);
        }

        $menuItem->load('images');
        $menuItem->syncPrimaryImagePath();

        return response()->json(['data' => new MenuItemResource($menuItem->load('category'))]);
    }

    public function setPrimary(Request $request, MenuItemImage $image): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $menuItem = $image->menuItem;

        DB::transaction(function () use ($menuItem, $image) {
            $menuItem->images()->update(['is_primary' => false]);
            $image->update(['is_primary' => true]);
        });

        $menuItem->load('images', 'category');
        $menuItem->syncPrimaryImagePath();

        return response()->json(['data' => new MenuItemResource($menuItem)]);
    }
}
