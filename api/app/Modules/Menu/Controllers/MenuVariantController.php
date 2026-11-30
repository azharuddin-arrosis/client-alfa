<?php

namespace App\Modules\Menu\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Menu\Models\MenuItem;
use App\Modules\Menu\Models\MenuVariantGroup;
use App\Modules\Menu\Models\MenuVariantOption;
use App\Modules\Menu\Resources\MenuVariantGroupResource;
use App\Modules\Menu\Resources\MenuVariantOptionResource;
use App\Modules\Pos\Models\OrderItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class MenuVariantController extends Controller
{
    public function index(Request $request, MenuItem $item): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $groups = $item->variantGroups()->with('options')->get();

        return response()->json([
            'data' => MenuVariantGroupResource::collection($groups)->resolve(),
        ]);
    }

    public function storeGroup(Request $request, MenuItem $item): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $data = $this->validatedGroup($request);
        $data['menu_item_id'] = $item->id;

        $group = MenuVariantGroup::create($data);

        return (new MenuVariantGroupResource($group->load('options')))
            ->response()
            ->setStatusCode(201);
    }

    public function updateGroup(Request $request, MenuVariantGroup $group): MenuVariantGroupResource
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $group->update($this->validatedGroup($request, $group));

        return new MenuVariantGroupResource($group->load('options'));
    }

    public function destroyGroup(Request $request, MenuVariantGroup $group): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        if ($this->isUsedByOrders($group)) {
            throw ValidationException::withMessages([
                'group' => ['Grup varian sudah dipakai order; nonaktifkan saja, jangan dihapus.'],
            ]);
        }

        $group->delete();

        return response()->json(null, 204);
    }

    public function storeOption(Request $request, MenuVariantGroup $group): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $option = $group->options()->create($this->validatedOption($request));

        return (new MenuVariantOptionResource($option))->response()->setStatusCode(201);
    }

    public function updateOption(Request $request, MenuVariantOption $option): MenuVariantOptionResource
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $option->update($this->validatedOption($request));

        return new MenuVariantOptionResource($option);
    }

    public function destroyOption(Request $request, MenuVariantOption $option): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $option->delete();

        return response()->json(null, 204);
    }

    /**
     * @return array<string, mixed>
     */
    private function validatedGroup(Request $request, ?MenuVariantGroup $group = null): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'required' => ['sometimes', 'boolean'],
            'min_select' => ['sometimes', 'integer', 'min:0', 'max:20'],
            'max_select' => ['sometimes', 'integer', 'min:1', 'max:20'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:65535'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $min = (int) ($data['min_select'] ?? $group?->min_select ?? 0);
        $max = (int) ($data['max_select'] ?? $group?->max_select ?? 1);
        $required = (bool) ($data['required'] ?? $group?->required ?? false);

        if ($required && $min < 1) {
            $min = 1;
            $data['min_select'] = 1;
        }

        if ($max < $min) {
            throw ValidationException::withMessages([
                'max_select' => ['max_select harus lebih besar atau sama dengan min_select.'],
            ]);
        }

        return $data;
    }

    /**
     * @return array<string, mixed>
     */
    private function validatedOption(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'price_delta' => ['sometimes', 'integer', 'min:-100000000', 'max:100000000'],
            'is_default' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:65535'],
            'is_active' => ['sometimes', 'boolean'],
        ]);
    }

    private function isUsedByOrders(MenuVariantGroup $group): bool
    {
        // Guard di level aplikasi: variant_summary disimpan sebagai JSON, jadi
        // dicek per item (filter sempit) lalu di-decode di PHP agar portabel.
        return OrderItem::query()
            ->where('menu_item_id', $group->menu_item_id)
            ->whereNotNull('variant_summary')
            ->get(['variant_summary'])
            ->contains(fn (OrderItem $item) => collect($item->variant_summary)
                ->contains(fn ($entry) => (int) ($entry['group_id'] ?? 0) === (int) $group->id));
    }
}
