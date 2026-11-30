<?php

namespace App\Modules\Pos\Services;

use App\Modules\Branch\Models\Branch;
use App\Modules\Menu\Models\MenuItem;
use Illuminate\Validation\ValidationException;

class PricingService
{
    /**
     * Hitung total pesanan dari sisi server (jangan percaya angka dari klien).
     *
     * @param  array<int, array{menu_item_id:int, qty:int, note?:string|null}>  $lines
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
            $unitPrice = $menuItem->effectivePrice();
            $basePrice = (int) $menuItem->price;
            $lineTotal = $unitPrice * $qty;
            $lineDiscount = max(0, ($basePrice - $unitPrice) * $qty);

            $items[] = [
                'menu_item_id' => $menuItem->id,
                'name' => $menuItem->name,
                'unit_price' => $unitPrice,
                'base_price' => $basePrice,
                'qty' => $qty,
                'line_total' => $lineTotal,
                'discount_total' => $lineDiscount,
                'note' => $line['note'] ?? null,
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
}
