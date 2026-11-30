<?php

namespace Database\Seeders;

use App\Modules\Menu\Models\MenuItem;
use App\Modules\Menu\Models\MenuVariantGroup;
use Illuminate\Database\Seeder;

/**
 * Contoh varian menu. Tidak dipanggil dari DatabaseSeeder (jalankan manual):
 *
 *   php artisan db:seed --class=MenuVariantSeeder
 */
class MenuVariantSeeder extends Seeder
{
    public function run(): void
    {
        $sizeItems = MenuItem::query()
            ->where(fn ($query) => $query->where('name', 'like', '%Nasi%')
                ->orWhere('name', 'like', '%Mie%')
                ->orWhere('name', 'like', '%Kopi%'))
            ->get();

        foreach ($sizeItems as $item) {
            $this->ensureGroup($item, 'Ukuran', true, 1, 1, [
                ['name' => 'Reguler', 'price_delta' => 0, 'is_default' => true],
                ['name' => 'Large', 'price_delta' => 8_000, 'is_default' => false],
            ]);
        }

        $spicyItems = MenuItem::query()
            ->where(fn ($query) => $query->where('name', 'like', '%Ayam%')
                ->orWhere('name', 'like', '%Sate%'))
            ->get();

        foreach ($spicyItems as $item) {
            $this->ensureGroup($item, 'Level Pedas', true, 1, 1, [
                ['name' => 'Level 0', 'price_delta' => 0, 'is_default' => true],
                ['name' => 'Level 1', 'price_delta' => 0],
                ['name' => 'Level 2', 'price_delta' => 0],
                ['name' => 'Level 3', 'price_delta' => 0],
                ['name' => 'Level 4', 'price_delta' => 0],
                ['name' => 'Level 5', 'price_delta' => 0],
            ]);
        }
    }

    /**
     * @param  array<int, array{name:string, price_delta:int, is_default?:bool}>  $options
     */
    private function ensureGroup(MenuItem $item, string $name, bool $required, int $min, int $max, array $options): void
    {
        $group = MenuVariantGroup::firstOrCreate(
            ['menu_item_id' => $item->id, 'name' => $name],
            ['required' => $required, 'min_select' => $min, 'max_select' => $max, 'is_active' => true],
        );

        foreach ($options as $index => $option) {
            $group->options()->firstOrCreate(
                ['name' => $option['name']],
                [
                    'price_delta' => $option['price_delta'],
                    'is_default' => $option['is_default'] ?? false,
                    'sort_order' => $index,
                    'is_active' => true,
                ],
            );
        }
    }
}
