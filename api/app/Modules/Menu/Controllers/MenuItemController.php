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

        $sortable = ['name', 'price', 'category_id', 'updated_at', 'created_at'];
        // Default: data terbaru di atas.
        $sort = in_array($request->string('sort')->toString(), $sortable, true)
            ? $request->string('sort')->toString()
            : 'created_at';
        $direction = $request->string('direction')->toString() === 'desc' ? 'desc' : 'asc';
        $perPage = min(100, max(1, $request->integer('per_page', 10)));

        $items = MenuItem::query()
            ->with('category', 'images', 'branches', 'variantGroups.options')
            ->when($request->integer('category_id'), fn ($query, $id) => $query->where('category_id', $id))
            ->when($request->has('available'), fn ($query) => $query->where('is_available', $request->boolean('available')))
            ->when($request->string('q')->toString(), fn ($query, $q) => $query->where('name', 'ilike', "%{$q}%"))
            ->when($request->string('promo')->toString() === 'yes', fn ($query) => $query->whereNotNull('promo_type'))
            ->when($request->string('promo')->toString() === 'no', fn ($query) => $query->whereNull('promo_type'))
            ->when($request->has('bestseller'), fn ($query) => $query->where('is_bestseller', $request->boolean('bestseller')))
            ->when($request->integer('price_min'), fn ($query, $min) => $query->where('price', '>=', $min))
            ->when($request->integer('price_max'), fn ($query, $max) => $query->where('price', '<=', $max))
            ->when($request->string('trashed')->toString() === 'only', fn ($query) => $query->onlyTrashed())
            ->when($request->string('trashed')->toString() === 'with', fn ($query) => $query->withTrashed())
            ->when($request->integer('branch_id'), fn ($query, $branchId) => $query->whereHas(
                'branches',
                fn ($branchQuery) => $branchQuery->where('branches.id', $branchId)->where('menu_item_branches.is_available', true),
            ))
            ->orderBy($sort, $direction)
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        return response()->json([
            'data' => MenuItemResource::collection($items->items())->resolve(),
            'meta' => [
                'current_page' => $items->currentPage(),
                'per_page' => $items->perPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
            ],
        ]);
    }

    public function show(Request $request, MenuItem $menuItem): MenuItemResource
    {
        abort_unless($request->user()->can('menu.read'), 403);

        return new MenuItemResource(
            $menuItem->load('category', 'images', 'branches', 'variantGroups.options')
        );
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $data = $this->validated($request);
        $branches = $data['branches'] ?? null;
        unset($data['branches']);

        $item = MenuItem::create($data);
        $this->syncBranches($item, $branches);

        return (new MenuItemResource($item->load('category', 'images', 'branches')))
            ->response()
            ->setStatusCode(201);
    }

    public function update(Request $request, MenuItem $menuItem): MenuItemResource
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $data = $this->validated($request, $menuItem);
        $branches = $data['branches'] ?? null;
        unset($data['branches']);

        $menuItem->update($data);
        $this->syncBranches($menuItem, $branches);

        return new MenuItemResource($menuItem->load('category', 'images', 'branches', 'variantGroups.options'));
    }

    public function updateAvailability(Request $request, MenuItem $menuItem): MenuItemResource
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $data = $request->validate(['is_available' => ['required', 'boolean']]);

        $menuItem->update($data);

        return new MenuItemResource(
            $menuItem->load('category', 'images', 'branches', 'variantGroups.options')
        );
    }

    /**
     * Soft delete: item masuk recycle bin, bisa dipulihkan lewat endpoint restore.
     */
    public function destroy(Request $request, MenuItem $menuItem): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $menuItem->delete();

        return response()->json(null, 204);
    }

    public function restore(Request $request, int $menuItem): MenuItemResource
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $item = MenuItem::withTrashed()->findOrFail($menuItem);
        $item->restore();

        return new MenuItemResource($item->load('category', 'images', 'branches'));
    }

    private function syncBranches(MenuItem $item, ?array $branchIds): void
    {
        if ($branchIds === null) {
            return;
        }

        $item->branches()->sync(
            collect($branchIds)
                ->mapWithKeys(fn ($id) => [(int) $id => ['is_available' => true]])
                ->all(),
        );
    }

    private function validated(Request $request, ?MenuItem $item = null): array
    {
        $data = $request->validate([
            'category_id' => ['required', 'integer', Rule::exists('menu_categories', 'id')],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'price' => ['required', 'integer', 'min:0', 'max:100000000'],
            'image' => ['nullable', 'string', 'max:255'],
            'promo_type' => ['nullable', 'in:percent,nominal'],
            'promo_value' => ['nullable', 'integer', 'min:1', 'max:100000000', 'required_with:promo_type'],
            'promo_label' => ['nullable', 'string', 'max:60'],
            'promo_start' => ['nullable', 'date'],
            'promo_end' => ['nullable', 'date', 'after_or_equal:promo_start'],
            'is_available' => ['sometimes', 'boolean'],
            'is_bestseller' => ['sometimes', 'boolean'],
            'branches' => ['sometimes', 'array'],
            'branches.*' => ['integer', Rule::exists('branches', 'id')],
        ], [
            'promo_value.required_with' => 'Isi nilai promo bila tipe promo dipilih.',
            'promo_end.after_or_equal' => 'Tanggal selesai promo tidak boleh sebelum tanggal mulai.',
        ]);

        if (($data['promo_type'] ?? null) === 'nominal' && ($data['promo_value'] ?? 0) >= $data['price']) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'promo_value' => ['Potongan nominal harus lebih kecil dari harga jual.'],
            ]);
        }

        if (($data['promo_type'] ?? null) === 'percent' && ($data['promo_value'] ?? 0) > 100) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'promo_value' => ['Diskon persen maksimal 100.'],
            ]);
        }

        return $data;
    }
}
