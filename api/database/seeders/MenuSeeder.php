<?php

namespace Database\Seeders;

use App\Modules\Branch\Models\Branch;
use App\Modules\Menu\Models\MenuCategory;
use App\Modules\Menu\Models\MenuItem;
use Illuminate\Database\Seeder;

class MenuSeeder extends Seeder
{
    /** @var array<string, list<array{0:string,1:int,2:string,3?:bool,4?:bool}>> */
    private const MENU = [
        'Nasi' => [
            ['Nasi Goreng Kampung', 42_000, 'nasi-goreng', true],
            ['Nasi Ayam Bakar', 48_000, 'nasi-ayam-bakar'],
            ['Nasi Rendang Sapi', 55_000, 'nasi-rendang', true],
            ['Nasi Uduk Komplit', 45_000, 'nasi-uduk'],
        ],
        'Mie' => [
            ['Mie Goreng Jawa', 38_000, 'mie-goreng'],
            ['Mie Kuah Bakso', 40_000, 'mie-bakso'],
            ['Kwetiau Siram', 45_000, 'kwetiau'],
        ],
        'Ayam' => [
            ['Ayam Geprek Sambal Ijo', 35_000, 'ayam-geprek', true],
            ['Ayam Penyet', 38_000, 'ayam-penyet'],
            ['Ayam Bakar Madu', 45_000, 'ayam-bakar-madu'],
        ],
        'Sate' => [
            ['Sate Ayam Madura', 42_000, 'sate-ayam'],
            ['Sate Taichan', 38_000, 'sate-taichan'],
        ],
        'Minuman' => [
            ['Es Teh Manis', 10_000, 'es-teh'],
            ['Es Jeruk', 14_000, 'es-jeruk'],
            ['Air Mineral', 8_000, 'air-mineral'],
            ['Lemon Tea', 18_000, 'lemon-tea'],
        ],
        'Kopi' => [
            ['Kopi Susu Gula Aren', 26_000, 'kopi-susu', true],
            ['Americano', 22_000, 'americano'],
            ['Cappuccino', 28_000, 'cappuccino'],
        ],
        'Dessert' => [
            ['Pisang Goreng Keju', 24_000, 'pisang-goreng'],
            ['Es Campur', 25_000, 'es-campur'],
            ['Klepon', 18_000, 'klepon'],
        ],
        'Paket' => [
            ['Paket Hemat Nasi + Ayam + Teh', 55_000, 'nasi-ayam-bakar'],
            ['Paket Keluarga', 185_000, 'nasi-rendang'],
        ],
    ];

    private function applyPromos(): void
    {
        $promos = [
            ['Nasi Goreng Kampung', 'percent', 20, 'Promo Spesial', 0, 14],
            ['Kopi Susu Gula Aren', 'nominal', 5_000, 'Diskon 5rb', 0, 7],
            ['Sate Taichan', 'percent', 15, 'Promo Gajian', 0, 10],
            ['Paket Hemat Nasi + Ayam + Teh', 'percent', 10, 'Hemat 10%', 0, 30],
        ];

        foreach ($promos as [$name, $type, $value, $label, $startOffset, $endOffset]) {
            MenuItem::query()->where('name', $name)->update([
                'promo_type' => $type,
                'promo_value' => $value,
                'promo_label' => $label,
                'promo_start' => now()->addDays($startOffset)->toDateString(),
                'promo_end' => now()->addDays($endOffset)->toDateString(),
            ]);
        }
    }

    private function assignAddons(): void
    {
        $drinks = MenuItem::query()
            ->whereHas('category', fn ($query) => $query->whereIn('name', ['Minuman', 'Kopi']))
            ->orderBy('price')
            ->get();

        $desserts = MenuItem::query()
            ->whereHas('category', fn ($query) => $query->where('name', 'Dessert'))
            ->orderBy('price')
            ->get();

        $foods = MenuItem::query()
            ->whereHas('category', fn ($query) => $query->whereIn('name', ['Nasi', 'Mie', 'Ayam', 'Sate', 'Paket']))
            ->get();

        foreach ($foods as $food) {
            $suggestions = $drinks->take(3)->merge($desserts->take(1));

            $food->addons()->syncWithoutDetaching(
                $suggestions->values()->mapWithKeys(fn ($addon, $index) => [
                    $addon->id => ['sort_order' => $index],
                ])->all(),
            );
        }

        foreach ($drinks as $drink) {
            $drink->addons()->syncWithoutDetaching(
                $desserts->values()->mapWithKeys(fn ($addon, $index) => [
                    $addon->id => ['sort_order' => $index],
                ])->all(),
            );
        }
    }

    private function assignBranches(): void
    {
        $jakarta = Branch::withoutGlobalScopes()->where('code', 'CBG-01')->first();
        $bandung = Branch::withoutGlobalScopes()->where('code', 'CBG-02')->first();

        if (! $jakarta) {
            return;
        }

        $all = MenuItem::query()->pluck('id');

        MenuItem::query()->each(function (MenuItem $item) use ($jakarta) {
            $item->branches()->syncWithoutDetaching([$jakarta->id => ['is_available' => true]]);
        });

        // Bandung hanya jual menu nasi, mie, ayam, minuman, kopi.
        if ($bandung) {
            $subset = MenuItem::query()
                ->whereHas('category', fn ($query) => $query->whereIn('name', ['Nasi', 'Mie', 'Ayam', 'Minuman', 'Kopi']))
                ->pluck('id');

            MenuItem::query()->whereIn('id', $subset)->each(function (MenuItem $item) use ($bandung) {
                $item->branches()->syncWithoutDetaching([$bandung->id => ['is_available' => true]]);
            });
        }
    }

    public function run(): void
    {
        $order = 0;

        foreach (self::MENU as $categoryName => $items) {
            $category = MenuCategory::updateOrCreate(
                ['name' => $categoryName],
                ['sort_order' => ++$order, 'is_active' => true],
            );

            foreach ($items as $item) {
                MenuItem::updateOrCreate(
                    ['name' => $item[0], 'category_id' => $category->id],
                    [
                        'price' => $item[1],
                        'image' => '/products/'.$item[2].'.jpg',
                        'is_bestseller' => (bool) ($item[3] ?? false),
                        'is_available' => $item[0] !== 'Kwetiau Siram',
                    ],
                );
            }
        }

        $this->applyPromos();

        $this->assignBranches();

        $this->assignAddons();

        $branch = Branch::withoutGlobalScopes()->where('code', 'CBG-01')->first();

        if (! $branch) {
            return;
        }

        foreach (range(1, 12) as $number) {
            $branch->diningTables()->updateOrCreate(
                ['code' => 'A-'.str_pad((string) $number, 2, '0', STR_PAD_LEFT)],
                [
                    'capacity' => $number <= 8 ? 4 : 6,
                    'area' => $number <= 8 ? 'indoor' : 'outdoor',
                    'is_active' => true,
                ],
            );
        }
    }
}
