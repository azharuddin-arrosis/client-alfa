<?php

namespace Database\Seeders;

use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Models\Recipe;
use App\Modules\Menu\Models\MenuItem;
use Illuminate\Database\Seeder;

/**
 * Resep contoh. Idempoten: updateOrCreate per menu, baris di-reset.
 * JANGAN dijalankan otomatis di DatabaseSeeder tanpa persetujuan.
 */
class RecipeSeeder extends Seeder
{
    /** @var array<string, array{name: string, yield_qty: float, yield_uom: string, items: list<array{0:string,1:float,2:string,3?:float}>}> */
    private const RECIPES = [
        'Nasi Goreng Kampung' => [
            'yield_qty' => 1,
            'yield_uom' => 'porsi',
            'items' => [
                ['BRG-001', 150, 'g', 2],
                ['TLR-001', 1, 'pcs', 0],
                ['MIN-001', 15, 'ml', 5],
                ['BMB-001', 5, 'g', 0],
                ['SAY-001', 20, 'g', 10],
                ['SAY-002', 10, 'g', 10],
                ['SAY-003', 15, 'g', 15],
                ['BMB-002', 3, 'g', 0],
            ],
        ],
        'Nasi Ayam Bakar' => [
            'yield_qty' => 1,
            'yield_uom' => 'porsi',
            'items' => [
                ['BRG-001', 150, 'g', 2],
                ['AYM-002', 180, 'g', 8],
                ['SAY-001', 20, 'g', 10],
                ['SAY-002', 10, 'g', 10],
                ['SAY-003', 10, 'g', 15],
                ['GLA-001', 8, 'g', 0],
                ['BMB-002', 3, 'g', 0],
                ['MIN-001', 10, 'ml', 5],
            ],
        ],
        'Kopi Susu Gula Aren' => [
            'yield_qty' => 1,
            'yield_uom' => 'gelas',
            'items' => [
                ['KPI-001', 18, 'g', 2],
                ['SUS-001', 120, 'ml', 3],
                ['GLA-001', 15, 'g', 0],
                ['SUS-002', 20, 'ml', 0],
            ],
        ],
    ];

    public function run(): void
    {
        foreach (self::RECIPES as $menuName => $spec) {
            $menuItem = MenuItem::where('name', $menuName)->first();

            if (! $menuItem) {
                continue;
            }

            $recipe = Recipe::updateOrCreate(
                ['menu_item_id' => $menuItem->id],
                [
                    'name' => $menuName,
                    'yield_qty' => $spec['yield_qty'],
                    'yield_uom' => $spec['yield_uom'],
                    'is_active' => true,
                ],
            );

            $recipe->items()->delete();

            foreach ($spec['items'] as [$code, $qty, $uom, $wastage]) {
                $item = InventoryItem::where('code', $code)->first();

                if (! $item) {
                    continue;
                }

                $recipe->items()->create([
                    'inventory_item_id' => $item->id,
                    'qty' => $qty,
                    'uom' => $uom,
                    'wastage_pct' => $wastage ?? 0,
                ]);
            }

            $menuItem->forceFill(['has_recipe' => true])->saveQuietly();
        }
    }
}
