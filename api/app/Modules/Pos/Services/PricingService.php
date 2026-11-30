<?php

namespace App\Modules\Pos\Services;

use App\Modules\Branch\Models\Branch;
use App\Modules\Menu\Models\MenuItem;
use App\Modules\Menu\Models\MenuVariantOption;
use Illuminate\Validation\ValidationException;

class PricingService
{
    /**
     * Hitung total pesanan dari sisi server (jangan percaya angka dari klien).
     *
     * @param  array<int, array{menu_item_id:int, qty:int, note?:string|null, variant_option_ids?:array<int,int>, seat_no?:int|null}>  $lines
     * @return array{items: array<int, array<string, mixed>>, subtotal:int, discount_total:int, service_total:int, tax_total:int, rounding_total:int, grand_total:int}
     */
    public function quote(Branch $branch, array $lines): array
    {
        $items = [];
        $subtotal = 0;
        $discountTotal = 0;

        foreach ($lines as $line) {
            $menuItem = MenuItem::query()->find($line['menu_item_id']);

            if (! $menuItem) {
                throw ValidationException::withMessages([
                    'items' => ["Menu id {$line['menu_item_id']} tidak ditemukan."],
                ]);
            }

            if (! $menuItem->is_available) {
                throw ValidationException::withMessages([
                    'items' => ["{$menuItem->name} sedang habis (86)."],
                ]);
            }

            $qty = max(1, (int) $line['qty']);
            $effectivePrice = $menuItem->effectivePrice();
            $basePrice = (int) $menuItem->price;

            [$variantSummary, $variantDelta] = $this->resolveVariants(
                $menuItem,
                array_map('intval', $line['variant_option_ids'] ?? []),
            );

            $unitPrice = $effectivePrice + $variantDelta;
            $lineTotal = $unitPrice * $qty;
            $lineDiscount = max(0, ($basePrice - $effectivePrice) * $qty);

            $items[] = [
                'menu_item_id' => $menuItem->id,
                'name' => $menuItem->name,
                'unit_price' => $unitPrice,
                'base_price' => $basePrice,
                'qty' => $qty,
                'seat_no' => isset($line['seat_no']) ? (int) $line['seat_no'] : null,
                'line_total' => $lineTotal,
                'discount_total' => $lineDiscount,
                'note' => $line['note'] ?? null,
                'variant_summary' => $variantSummary ?: null,
                'variants_total' => $variantDelta * $qty,
            ];

            $subtotal += $lineTotal;
            $discountTotal += $lineDiscount;
        }

        if ($items === []) {
            throw ValidationException::withMessages(['items' => ['Pesanan minimal berisi satu item.']]);
        }

        $serviceRate = (float) $branch->service_rate;
        $taxRate = (float) $branch->tax_rate;

        $serviceTotal = (int) round($subtotal * $serviceRate / 100);
        $taxBase = $branch->tax_included ? $subtotal : $subtotal + $serviceTotal;
        $taxTotal = (int) round($taxBase * $taxRate / 100);
        $grandBeforeRounding = $subtotal + $serviceTotal + $taxTotal;

        $roundingTo = (int) ($branch->rounding_to ?? 0);
        $grandTotal = $grandBeforeRounding;
        $roundingTotal = 0;

        if ($roundingTo > 0) {
            $grandTotal = (int) (round($grandBeforeRounding / $roundingTo) * $roundingTo);
            $roundingTotal = $grandTotal - $grandBeforeRounding;
        }

        return [
            'items' => $items,
            'subtotal' => $subtotal,
            'discount_total' => $discountTotal,
            'service_total' => $serviceTotal,
            'tax_total' => $taxTotal,
            'rounding_total' => $roundingTotal,
            'rounding_to' => $roundingTo,
            'pre_round_total' => $grandBeforeRounding,
            'grand_total' => $grandTotal,
        ];
    }

    /**
     * Validasi pilihan varian terhadap grupnya dan hitung delta harga per unit.
     *
     * @param  array<int, int>  $optionIds
     * @return array{0: array<int, array<string, mixed>>, 1: int}
     */
    private function resolveVariants(MenuItem $menuItem, array $optionIds): array
    {
        $groups = $menuItem->variantGroups()->with(['options' => fn ($query) => $query->where('is_active', true)])->get();

        if ($optionIds === []) {
            $required = $groups->first(fn ($group) => $group->is_active && $group->required);

            if ($required) {
                throw ValidationException::withMessages([
                    'items' => ["Varian \"{$required->name}\" untuk {$menuItem->name} wajib dipilih."],
                ]);
            }

            return [[], 0];
        }

        $options = MenuVariantOption::query()
            ->with('group')
            ->whereIn('id', $optionIds)
            ->get();

        if ($options->count() !== count(array_unique($optionIds))) {
            throw ValidationException::withMessages([
                'items' => ["Pilihan varian untuk {$menuItem->name} tidak valid."],
            ]);
        }

        $selected = [];

        foreach ($options as $option) {
            $group = $option->group;

            if (! $group || (int) $group->menu_item_id !== (int) $menuItem->id || ! $option->is_active || ! $group->is_active) {
                throw ValidationException::withMessages([
                    'items' => ["Varian {$option->name} bukan milik {$menuItem->name}."],
                ]);
            }

            $selected[$group->id]['group'] = $group;
            $selected[$group->id]['options'][] = $option;
        }

        foreach ($selected as $entry) {
            /** @var \App\Modules\Menu\Models\MenuVariantGroup $group */
            $group = $entry['group'];
            $count = count($entry['options']);
            $min = max($group->required ? 1 : 0, (int) $group->min_select);
            $max = max($min, (int) $group->max_select);

            if ($count < $min || $count > $max) {
                throw ValidationException::withMessages([
                    'items' => ["Varian \"{$group->name}\" harus dipilih {$min}–{$max} opsi."],
                ]);
            }
        }

        $summary = [];
        $delta = 0;

        foreach ($selected as $entry) {
            /** @var \App\Modules\Menu\Models\MenuVariantGroup $group */
            $group = $entry['group'];

            foreach ($entry['options'] as $option) {
                $summary[] = [
                    'group_id' => $group->id,
                    'group' => $group->name,
                    'option_id' => $option->id,
                    'option' => $option->name,
                    'price_delta' => (int) $option->price_delta,
                ];
                $delta += (int) $option->price_delta;
            }
        }

        return [$summary, $delta];
    }
}
