<?php

namespace App\Modules\Inventory\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Resources\InventoryItemResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InventoryItemController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user()->can('stock.read'), 403);

        $perPage = min(100, max(1, $request->integer('per_page', 10)));

        $items = InventoryItem::query()
            ->with('category', 'uoms')
            ->when($request->integer('category_id'), fn ($query, $id) => $query->where('category_id', $id))
            ->when($request->has('is_active'), fn ($query) => $query->where('is_active', $request->boolean('is_active')))
            ->when($request->string('q')->toString(), fn ($query, $q) => $query->where(
                fn ($inner) => $inner->whereLike('name', "%{$q}%", caseSensitive: false)
                    ->orWhereLike('code', "%{$q}%", caseSensitive: false)
            ))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        return response()->json([
            'data' => InventoryItemResource::collection($items->items())->resolve(),
            'meta' => [
                'current_page' => $items->currentPage(),
                'per_page' => $items->perPage(),
                'last_page' => $items->lastPage(),
                'total' => $items->total(),
            ],
        ]);
    }

    public function show(Request $request, InventoryItem $item): InventoryItemResource
    {
        abort_unless($request->user()->can('stock.read'), 403);

        return new InventoryItemResource($item->load('category', 'uoms'));
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('stock.adjust'), 403);

        $data = $this->validated($request);
        $uoms = $data['uoms'] ?? [];
        unset($data['uoms']);

        $item = InventoryItem::create($data);
        $this->syncUoms($item, $uoms);

        return (new InventoryItemResource($item->load('category', 'uoms')))
            ->response()
            ->setStatusCode(201);
    }

    public function update(Request $request, InventoryItem $item): InventoryItemResource
    {
        abort_unless($request->user()->can('stock.adjust'), 403);

        $data = $this->validated($request, $item);
        $uoms = $data['uoms'] ?? null;
        unset($data['uoms']);

        $item->update($data);

        if ($uoms !== null) {
            $this->syncUoms($item, $uoms);
        }

        return new InventoryItemResource($item->load('category', 'uoms'));
    }

    private function validated(Request $request, ?InventoryItem $item = null): array
    {
        return $request->validate([
            'code' => ['required', 'string', 'max:40', Rule::unique('inventory_items', 'code')->ignore($item?->id)],
            'name' => ['required', 'string', 'max:120'],
            'category_id' => ['nullable', 'integer', 'exists:inventory_categories,id'],
            'base_uom' => ['required', Rule::in(['g', 'ml', 'pcs'])],
            'yield_pct' => ['sometimes', 'numeric', 'gt:0', 'max:100'],
            'shelf_life_days' => ['nullable', 'integer', 'min:0'],
            'min_stock' => ['sometimes', 'numeric', 'min:0'],
            'average_cost' => ['sometimes', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
            'uoms' => ['sometimes', 'array'],
            'uoms.*.uom' => ['required', 'string', 'max:10'],
            'uoms.*.factor' => ['required', 'numeric', 'gt:0'],
            'uoms.*.is_base' => ['sometimes', 'boolean'],
        ]);
    }

    /** @param  list<array{uom:string,factor:numeric,is_base?:bool}>  $uoms */
    private function syncUoms(InventoryItem $item, array $uoms): void
    {
        if ($uoms === []) {
            return;
        }

        $item->uoms()->delete();

        foreach ($uoms as $uom) {
            $item->uoms()->create([
                'uom' => $uom['uom'],
                'factor' => $uom['factor'],
                'is_base' => $uom['uom'] === $item->base_uom || ($uom['is_base'] ?? false),
            ]);
        }
    }
}
