<?php

namespace App\Modules\PublicOrder\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Models\DiningTable;
use App\Modules\Menu\Models\MenuItem;
use App\Modules\Pos\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PublicOrderController extends Controller
{
    /**
     * Buat order publik (QR / online) tanpa login.
     * Total dihitung penuh di server.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'table_code' => ['nullable', 'string', 'max:20'],
            'channel' => ['required', 'in:qr,online'],
            'name' => ['required', 'string', 'max:100'],
            'phone' => ['required', 'string', 'max:30', 'regex:/^[0-9+()\-\s]{6,30}$/'],
            'type' => ['nullable', 'in:dine_in,takeaway,delivery,drive_thru'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.menu_item_id' => ['required', 'integer', 'exists:menu_items,id'],
            'items.*.qty' => ['required', 'integer', 'min:1', 'max:99'],
            'items.*.note' => ['nullable', 'string', 'max:200'],
            'items.*.variant_option_ids' => ['nullable', 'array'],
            'items.*.variant_option_ids.*' => ['integer'],
        ]);

        $branch = Branch::query()->findOrFail($data['branch_id']);
        $channel = $data['channel'];

        $tableId = null;

        if (! empty($data['table_code'])) {
            $tableId = DiningTable::withoutGlobalScopes()
                ->where('branch_id', $branch->id)
                ->where('code', $data['table_code'])
                ->value('id');

            if ($tableId === null) {
                throw ValidationException::withMessages([
                    'table_code' => ['Kode meja tidak ditemukan di cabang ini.'],
                ]);
            }
        }

        $menuItems = MenuItem::query()
            ->whereIn('id', collect($data['items'])->pluck('menu_item_id')->all())
            ->get()
            ->keyBy('id');

        $this->assertItemsSellableAtBranch($branch->id, $menuItems);

        $quote = $this->quote($branch, $data['items'], $menuItems);

        $orderUser = $this->resolveOrderUser($branch->id);

        $order = DB::transaction(function () use ($data, $branch, $quote, $orderUser, $channel, $tableId) {
            $order = new Order();
            $order->fill([
                'code' => Order::nextCode($branch->id),
                'branch_id' => $branch->id,
                'shift_id' => null,
                'user_id' => $orderUser->id,
                'table_id' => $tableId,
                'type' => $data['type'] ?? ($channel === 'qr' ? 'dine_in' : 'takeaway'),
                'guest_count' => 1,
                'customer_name' => $data['name'],
                'status' => 'open',
                'subtotal' => $quote['subtotal'],
                'discount_total' => $quote['discount_total'],
                'service_total' => $quote['service_total'],
                'tax_total' => $quote['tax_total'],
                'rounding_total' => $quote['rounding_total'],
                'grand_total' => $quote['grand_total'],
            ]);
            $order->channel = $channel;
            $order->source_token = Str::random(32);
            $order->customer_phone = $data['phone'];
            $order->save();

            $order->items()->createMany($quote['items']);

            return $order;
        });

        $this->recordCreatedEvent($order, ['created_by_system' => true, 'channel' => $channel]);

        return response()->json([
            'data' => $this->payload($order->load('items')),
        ], 201);
    }

    public function show(string $token): JsonResponse
    {
        $order = Order::query()
            ->where('source_token', $token)
            ->with('items')
            ->firstOrFail();

        return response()->json(['data' => $this->payload($order)]);
    }

    /** @param  \Illuminate\Support\Collection<int, MenuItem>  $menuItems */
    private function assertItemsSellableAtBranch(int $branchId, $menuItems): void
    {
        foreach ($menuItems as $item) {
            $sellable = $item->is_available
                && $item->branches()
                    ->where('branches.id', $branchId)
                    ->where('menu_item_branches.is_available', true)
                    ->exists();

            if (! $sellable) {
                throw ValidationException::withMessages([
                    'items' => ["{$item->name} tidak tersedia di cabang ini."],
                ]);
            }
        }
    }

    /**
     * @param  array<int, array<string, mixed>>  $inputItems
     * @param  \Illuminate\Support\Collection<int, MenuItem>  $menuItems
     * @return array{items: array<int, array<string, mixed>>, subtotal:int, discount_total:int, service_total:int, tax_total:int, rounding_total:int, grand_total:int}
     */
    private function quote(Branch $branch, array $inputItems, $menuItems): array
    {
        $hasVariants = collect($inputItems)->contains(
            fn (array $line) => ! empty($line['variant_option_ids']),
        );

        $pricingClass = 'App\\Modules\\Pos\\Services\\PricingService';

        if (! $hasVariants && class_exists($pricingClass)) {
            $quote = app($pricingClass)->quote($branch, $inputItems);
            $quote['items'] = array_map(fn (array $item) => $item + [
                'variant_summary' => null,
                'variants_total' => 0,
            ], $quote['items']);

            return $quote;
        }

        return $this->quoteManually($branch, $inputItems, $menuItems);
    }

    /**
     * Hitung sendiri (dipakai saat ada varian atau PricingService tidak tersedia).
     *
     * @param  array<int, array<string, mixed>>  $inputItems
     * @param  \Illuminate\Support\Collection<int, MenuItem>  $menuItems
     * @return array{items: array<int, array<string, mixed>>, subtotal:int, discount_total:int, service_total:int, tax_total:int, rounding_total:int, grand_total:int}
     */
    private function quoteManually(Branch $branch, array $inputItems, $menuItems): array
    {
        $items = [];
        $subtotal = 0;
        $discountTotal = 0;

        foreach ($inputItems as $input) {
            $item = $menuItems->get((int) $input['menu_item_id']);

            if (! $item) {
                throw ValidationException::withMessages(['items' => ['Menu tidak ditemukan.']]);
            }

            $qty = max(1, (int) $input['qty']);
            [$variants, $variantTotal] = $this->resolveVariants($item, $input['variant_option_ids'] ?? []);

            $unitPrice = $item->effectivePrice() + $variantTotal;
            $basePrice = (int) $item->price;
            $lineTotal = $unitPrice * $qty;
            $lineDiscount = max(0, ($basePrice - $unitPrice) * $qty);

            $items[] = [
                'menu_item_id' => $item->id,
                'name' => $item->name,
                'unit_price' => $unitPrice,
                'base_price' => $basePrice,
                'qty' => $qty,
                'line_total' => $lineTotal,
                'discount_total' => $lineDiscount,
                'note' => $input['note'] ?? null,
                'variant_summary' => $variants,
                'variants_total' => $variantTotal * $qty,
            ];

            $subtotal += $lineTotal;
            $discountTotal += $lineDiscount;
        }

        if ($items === []) {
            throw ValidationException::withMessages(['items' => ['Pesanan minimal berisi satu item.']]);
        }

        $serviceTotal = (int) round($subtotal * (float) $branch->service_rate / 100);
        $taxBase = $branch->tax_included ? $subtotal : $subtotal + $serviceTotal;
        $taxTotal = (int) round($taxBase * (float) $branch->tax_rate / 100);
        $beforeRounding = $subtotal + $serviceTotal + $taxTotal;

        $roundingTo = (int) ($branch->rounding_to ?? 0);
        $grandTotal = $beforeRounding;
        $roundingTotal = 0;

        if ($roundingTo > 0) {
            $grandTotal = (int) (round($beforeRounding / $roundingTo) * $roundingTo);
            $roundingTotal = $grandTotal - $beforeRounding;
        }

        return [
            'items' => $items,
            'subtotal' => $subtotal,
            'discount_total' => $discountTotal,
            'service_total' => $serviceTotal,
            'tax_total' => $taxTotal,
            'rounding_total' => $roundingTotal,
            'grand_total' => $grandTotal,
        ];
    }

    /**
     * @param  array<int, int|string>  $optionIds
     * @return array{0: array<int, array<string, mixed>>, 1: int}
     */
    private function resolveVariants(MenuItem $item, array $optionIds): array
    {
        if ($optionIds === []) {
            return [[], 0];
        }

        $optionClass = 'App\\Modules\\Menu\\Models\\MenuVariantOption';

        if (! class_exists($optionClass)) {
            throw ValidationException::withMessages(['items' => ['Varian menu belum tersedia.']]);
        }

        $options = $optionClass::query()
            ->whereIn('id', $optionIds)
            ->where('is_active', true)
            ->with('group')
            ->get();

        if ($options->count() !== count(array_unique($optionIds))) {
            throw ValidationException::withMessages(['items' => ['Pilihan varian tidak valid.']]);
        }

        $summary = [];
        $total = 0;

        foreach ($options as $option) {
            if (! $option->group || (int) $option->group->menu_item_id !== (int) $item->id) {
                throw ValidationException::withMessages(['items' => ['Pilihan varian bukan milik menu ini.']]);
            }

            $summary[] = [
                'group' => $option->group->name,
                'option' => $option->name,
                'price_delta' => (int) $option->price_delta,
            ];
            $total += (int) $option->price_delta;
        }

        return [$summary, $total];
    }

    private function resolveOrderUser(int $branchId): User
    {
        $user = User::query()
            ->where('branch_id', $branchId)
            ->whereHas('roles', fn ($query) => $query->where('name', 'owner'))
            ->orderBy('id')
            ->first()
            ?? User::query()->where('branch_id', $branchId)->orderBy('id')->first();

        if (! $user) {
            throw ValidationException::withMessages([
                'branch_id' => ['Cabang belum memiliki user; order publik tidak bisa dibuat.'],
            ]);
        }

        return $user;
    }

    /** @param  array<string, mixed>  $payload */
    private function recordCreatedEvent(Order $order, array $payload): void
    {
        if (! Schema::hasTable('order_events')) {
            return;
        }

        try {
            DB::table('order_events')->insert([
                'order_id' => $order->id,
                'type' => 'created',
                'payload' => json_encode($payload),
                'user_id' => $order->user_id,
                'created_at' => now(),
            ]);
        } catch (\Throwable $e) {
            Log::warning('public_order.event_failed', ['order_id' => $order->id, 'error' => $e->getMessage()]);
        }
    }

    /** @return array<string, mixed> */
    private function payload(Order $order): array
    {
        return [
            'id' => $order->id,
            'code' => $order->code,
            'token' => $order->source_token,
            'channel' => $order->channel,
            'status' => $order->status,
            'branch_id' => $order->branch_id,
            'type' => $order->type,
            'table_id' => $order->table_id,
            'customer_name' => $order->customer_name,
            'customer_phone' => $order->customer_phone,
            'subtotal' => $order->subtotal,
            'discount_total' => $order->discount_total,
            'service_total' => $order->service_total,
            'tax_total' => $order->tax_total,
            'rounding_total' => $order->rounding_total,
            'grand_total' => $order->grand_total,
            'created_at' => $order->created_at?->toIso8601String(),
            'items' => $order->items->map(fn ($item) => [
                'id' => $item->id,
                'menu_item_id' => $item->menu_item_id,
                'name' => $item->name,
                'qty' => $item->qty,
                'unit_price' => $item->unit_price,
                'line_total' => $item->line_total,
                'note' => $item->note,
                'variant_summary' => $item->variant_summary,
            ])->values(),
        ];
    }
}
