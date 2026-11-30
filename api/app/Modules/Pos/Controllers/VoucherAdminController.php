<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Menu\Models\MenuItem;
use App\Modules\Pos\Models\Voucher;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class VoucherAdminController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorizePromo($request);

        $query = Voucher::query()
            ->when($request->string('q')->toString(), fn ($q, $term) => $q->where(function ($inner) use ($term) {
                $inner->where('code', 'ilike', "%{$term}%")
                    ->orWhere('label', 'ilike', "%{$term}%");
            }))
            ->when($request->has('is_active'), fn ($q) => $q->where('is_active', $request->boolean('is_active')))
            ->orderByDesc('id');

        $perPage = min(100, max(1, $request->integer('per_page', 50)));
        $vouchers = $query->paginate($perPage)->withQueryString();

        return response()->json([
            'data' => $vouchers->getCollection()->map(fn (Voucher $voucher) => $this->payload($voucher))->values(),
            'meta' => [
                'current_page' => $vouchers->currentPage(),
                'per_page' => $vouchers->perPage(),
                'last_page' => $vouchers->lastPage(),
                'total' => $vouchers->total(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizePromo($request);

        $data = $this->validated($request);
        $data['code'] = strtoupper($data['code']);

        $voucher = Voucher::query()->create($data);

        return response()->json(['data' => $this->payload($voucher)], 201);
    }

    public function update(Request $request, Voucher $voucher): JsonResponse
    {
        $this->authorizePromo($request);

        $data = $this->validated($request, $voucher);

        if (isset($data['code'])) {
            $data['code'] = strtoupper($data['code']);
        }

        $voucher->update($data);

        return response()->json(['data' => $this->payload($voucher->fresh())]);
    }

    public function destroy(Request $request, Voucher $voucher): JsonResponse
    {
        $this->authorizePromo($request);

        $voucher->delete();

        return response()->json(['data' => ['deleted' => true, 'id' => $voucher->id]]);
    }

    /**
     * Menu item dengan promo aktif pada hari ini.
     */
    public function promos(Request $request): JsonResponse
    {
        $this->authorizePromo($request);

        $today = now()->toDateString();

        $items = MenuItem::query()
            ->with('category:id,name')
            ->whereNotNull('promo_type')
            ->where('is_available', true)
            ->where(fn ($q) => $q->whereNull('promo_start')->orWhereDate('promo_start', '<=', $today))
            ->where(fn ($q) => $q->whereNull('promo_end')->orWhereDate('promo_end', '>=', $today))
            ->orderBy('name')
            ->get()
            ->map(fn (MenuItem $item) => [
                'id' => $item->id,
                'name' => $item->name,
                'category' => $item->category?->name,
                'price' => (int) $item->price,
                'promo_type' => $item->promo_type,
                'promo_value' => (int) $item->promo_value,
                'promo_label' => $item->promo_label,
                'promo_price' => $item->promoPrice(),
                'promo_start' => $item->promo_start?->toDateString(),
                'promo_end' => $item->promo_end?->toDateString(),
            ])
            ->values();

        return response()->json(['data' => $items]);
    }

    private function authorizePromo(Request $request): void
    {
        $user = $request->user();

        abort_unless(
            $user && ($user->can('promo.manage') || $user->can('menu.manage')),
            403,
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request, ?Voucher $voucher = null): array
    {
        $required = $voucher ? 'sometimes' : 'required';

        return $request->validate([
            'code' => [$required, 'string', 'max:30', Rule::unique('vouchers', 'code')->ignore($voucher?->id)],
            'label' => [$required, 'string', 'max:80'],
            'type' => ['nullable', 'in:percent,nominal'],
            'value' => [$required, 'integer', 'min:0', 'max:100000000'],
            'min_purchase' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'max_discount' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'valid_from' => ['nullable', 'date'],
            'valid_to' => ['nullable', 'date', 'after_or_equal:valid_from'],
            'usage_limit' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'is_active' => ['nullable', 'boolean'],
        ]);
    }

    private function payload(Voucher $voucher): array
    {
        return [
            'id' => $voucher->id,
            'code' => $voucher->code,
            'label' => $voucher->label,
            'type' => $voucher->type,
            'value' => (int) $voucher->value,
            'min_purchase' => (int) $voucher->min_purchase,
            'max_discount' => $voucher->max_discount !== null ? (int) $voucher->max_discount : null,
            'valid_from' => $voucher->valid_from?->toDateString(),
            'valid_to' => $voucher->valid_to?->toDateString(),
            'usage_limit' => $voucher->usage_limit !== null ? (int) $voucher->usage_limit : null,
            'used_count' => (int) $voucher->used_count,
            'is_active' => (bool) $voucher->is_active,
        ];
    }
}
