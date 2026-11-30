<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Inventory\Models\InventoryCategory;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Models\StockLevel;
use App\Modules\Inventory\Models\StockMutation;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\StockService;
use Illuminate\Database\Seeder;

class InventorySeeder extends Seeder
{
    public function run(): void
    {
        $branch = Branch::withoutGlobalScopes()->where('code', 'CBG-01')->first()
            ?? Branch::withoutGlobalScopes()->first();

        if (! $branch) {
            return;
        }

        $pusat = Warehouse::updateOrCreate(
            ['branch_id' => $branch->id, 'code' => 'GD-PUSAT'],
            ['name' => 'Gudang Pusat '.$branch->code, 'type' => 'central', 'is_active' => true],
        );

        $cabang = Warehouse::updateOrCreate(
            ['branch_id' => $branch->id, 'code' => 'GD-CABANG'],
            ['name' => 'Gudang Cabang '.$branch->code, 'type' => 'branch', 'is_active' => true],
        );

        $categories = [];
        foreach ([
            'Beras & Biji', 'Protein', 'Sayur & Buah', 'Minyak & Bumbu',
            'Dairy & Telur', 'Kopi & Minuman', 'Tepung & Gula', 'Kemasan',
        ] as $index => $name) {
            $categories[$name] = InventoryCategory::updateOrCreate(
                ['name' => $name],
                ['sort_order' => $index + 1],
            );
        }

        $user = User::withoutGlobalScopes()->where('email', 'owner@resto.test')->first();
        $stock = app(StockService::class);

        foreach ($this->items() as $row) {
            $item = InventoryItem::updateOrCreate(
                ['code' => $row['code']],
                [
                    'name' => $row['name'],
                    'category_id' => $categories[$row['category']]->id,
                    'base_uom' => $row['base'],
                    'yield_pct' => $row['yield'] ?? 100,
                    'shelf_life_days' => $row['shelf'] ?? null,
                    'min_stock' => $row['min'],
                    'average_cost' => $row['cost'],
                    'is_active' => true,
                ],
            );

            $item->uoms()->delete();
            $item->uoms()->create(['uom' => $item->base_uom, 'factor' => 1, 'is_base' => true]);
            foreach ($row['uoms'] as [$uom, $factor]) {
                $item->uoms()->create(['uom' => $uom, 'factor' => $factor, 'is_base' => false]);
            }

            if (! StockLevel::where('warehouse_id', $pusat->id)->where('item_id', $item->id)->exists()) {
                $stock->mutate(
                    $pusat,
                    $item,
                    'grn_in',
                    $row['stock'],
                    unitCost: $item->average_cost,
                    note: 'Stok awal seeder',
                    user: $user,
                );
            }
        }

        $this->sampleBranchStock($stock, $cabang, $user);
        $this->sampleCorrections($stock, $pusat, $user);
    }

    private function sampleBranchStock(StockService $stock, Warehouse $warehouse, ?User $user): void
    {
        foreach (['BRG-001' => 25000, 'MIN-001' => 8000, 'AYM-001' => 5000] as $code => $qty) {
            $item = InventoryItem::where('code', $code)->first();

            if ($item && ! StockLevel::where('warehouse_id', $warehouse->id)->where('item_id', $item->id)->exists()) {
                $stock->mutate($warehouse, $item, 'grn_in', $qty, unitCost: $item->average_cost, note: 'Stok awal cabang', user: $user);
            }
        }
    }

    private function sampleCorrections(StockService $stock, Warehouse $warehouse, ?User $user): void
    {
        $item = InventoryItem::where('code', 'SAY-001')->first();

        if (! $item) {
            return;
        }

        if (! StockMutation::where('warehouse_id', $warehouse->id)->where('item_id', $item->id)->where('type', 'waste_out')->exists()) {
            $stock->mutate($warehouse, $item, 'waste_out', -500, unitCost: $item->average_cost, note: 'RUSAK Bawang busuk', user: $user);
        }

        if (! StockMutation::where('warehouse_id', $warehouse->id)->where('item_id', $item->id)->where('type', 'adjust')->exists()) {
            $stock->mutate($warehouse, $item, 'adjust', 250, unitCost: $item->average_cost, note: 'Koreksi hitung fisik', user: $user);
        }
    }

    /**
     * @return list<array{code:string,name:string,category:string,base:string,uoms:list<array{0:string,1:float|int}>,min:float|int,cost:int,stock:float|int,shelf?:int,yield?:float|int}>
     */
    private function items(): array
    {
        return [
            // Beras & Biji
            ['code' => 'BRG-001', 'name' => 'Beras Premium', 'category' => 'Beras & Biji', 'base' => 'g', 'uoms' => [['kg', 1000], ['sak', 25000]], 'min' => 10000, 'cost' => 14, 'stock' => 150000, 'shelf' => 180],
            ['code' => 'BRG-002', 'name' => 'Beras Ketan', 'category' => 'Beras & Biji', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 2000, 'cost' => 16, 'stock' => 20000, 'shelf' => 180],
            // Protein
            ['code' => 'AYM-001', 'name' => 'Ayam Fillet', 'category' => 'Protein', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 3000, 'cost' => 45, 'stock' => 18000, 'shelf' => 3],
            ['code' => 'AYM-002', 'name' => 'Ayam Potong', 'category' => 'Protein', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 5000, 'cost' => 38, 'stock' => 30000, 'shelf' => 3],
            ['code' => 'DAG-001', 'name' => 'Daging Sapi', 'category' => 'Protein', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 2000, 'cost' => 130, 'stock' => 12000, 'shelf' => 4],
            ['code' => 'IKN-001', 'name' => 'Ikan Salmon', 'category' => 'Protein', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 1000, 'cost' => 180, 'stock' => 4000, 'shelf' => 2],
            // Sayur & Buah
            ['code' => 'SAY-001', 'name' => 'Bawang Merah', 'category' => 'Sayur & Buah', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 2000, 'cost' => 35, 'stock' => 1500, 'shelf' => 30],
            ['code' => 'SAY-002', 'name' => 'Bawang Putih', 'category' => 'Sayur & Buah', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 1500, 'cost' => 40, 'stock' => 6000, 'shelf' => 30],
            ['code' => 'SAY-003', 'name' => 'Cabai Merah', 'category' => 'Sayur & Buah', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 1000, 'cost' => 55, 'stock' => 3000, 'shelf' => 7],
            ['code' => 'SAY-004', 'name' => 'Tomat', 'category' => 'Sayur & Buah', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 2000, 'cost' => 18, 'stock' => 5000, 'shelf' => 7],
            ['code' => 'SAY-005', 'name' => 'Kentang', 'category' => 'Sayur & Buah', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 3000, 'cost' => 16, 'stock' => 12000, 'shelf' => 30],
            ['code' => 'SAY-006', 'name' => 'Selada', 'category' => 'Sayur & Buah', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 500, 'cost' => 30, 'stock' => 300, 'shelf' => 3],
            // Minyak & Bumbu
            ['code' => 'MIN-001', 'name' => 'Minyak Goreng', 'category' => 'Minyak & Bumbu', 'base' => 'ml', 'uoms' => [['liter', 1000], ['jerigen', 18000]], 'min' => 10000, 'cost' => 17, 'stock' => 60000, 'shelf' => 365],
            ['code' => 'BMB-001', 'name' => 'Margarin', 'category' => 'Minyak & Bumbu', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 1000, 'cost' => 25, 'stock' => 4000, 'shelf' => 180],
            ['code' => 'BMB-002', 'name' => 'Garam', 'category' => 'Minyak & Bumbu', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 2000, 'cost' => 8, 'stock' => 8000, 'shelf' => 730],
            ['code' => 'BMB-003', 'name' => 'Merica Bubuk', 'category' => 'Minyak & Bumbu', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 300, 'cost' => 90, 'stock' => 900, 'shelf' => 365],
            // Dairy & Telur
            ['code' => 'TLR-001', 'name' => 'Telur Ayam', 'category' => 'Dairy & Telur', 'base' => 'pcs', 'uoms' => [['tray', 30]], 'min' => 60, 'cost' => 2500, 'stock' => 600, 'shelf' => 21],
            ['code' => 'SUS-001', 'name' => 'Susu UHT Full Cream', 'category' => 'Dairy & Telur', 'base' => 'ml', 'uoms' => [['liter', 1000], ['dus', 12000]], 'min' => 5000, 'cost' => 18, 'stock' => 30000, 'shelf' => 120],
            ['code' => 'SUS-002', 'name' => 'Susu Kental Manis', 'category' => 'Dairy & Telur', 'base' => 'ml', 'uoms' => [['kaleng', 370]], 'min' => 2000, 'cost' => 22, 'stock' => 7400, 'shelf' => 365],
            ['code' => 'KEJ-001', 'name' => 'Keju Cheddar', 'category' => 'Dairy & Telur', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 500, 'cost' => 150, 'stock' => 2000, 'shelf' => 90],
            // Kopi & Minuman
            ['code' => 'KPI-001', 'name' => 'Kopi Arabika Biji', 'category' => 'Kopi & Minuman', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 2000, 'cost' => 120, 'stock' => 10000, 'shelf' => 180],
            ['code' => 'KPI-002', 'name' => 'Kopi Robusta Biji', 'category' => 'Kopi & Minuman', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 2000, 'cost' => 85, 'stock' => 10000, 'shelf' => 180],
            ['code' => 'MIN-002', 'name' => 'Sirup Vanila', 'category' => 'Kopi & Minuman', 'base' => 'ml', 'uoms' => [['botol', 700]], 'min' => 1000, 'cost' => 30, 'stock' => 3500, 'shelf' => 365],
            // Tepung & Gula
            ['code' => 'GLA-001', 'name' => 'Gula Pasir', 'category' => 'Tepung & Gula', 'base' => 'g', 'uoms' => [['kg', 1000], ['sak', 50000]], 'min' => 5000, 'cost' => 15, 'stock' => 50000, 'shelf' => 365],
            ['code' => 'TPG-001', 'name' => 'Tepung Terigu', 'category' => 'Tepung & Gula', 'base' => 'g', 'uoms' => [['kg', 1000], ['sak', 25000]], 'min' => 5000, 'cost' => 12, 'stock' => 40000, 'shelf' => 180],
            ['code' => 'TPG-002', 'name' => 'Tepung Maizena', 'category' => 'Tepung & Gula', 'base' => 'g', 'uoms' => [['kg', 1000]], 'min' => 1000, 'cost' => 18, 'stock' => 5000, 'shelf' => 180],
            // Kemasan
            ['code' => 'KMS-001', 'name' => 'Box Nasi', 'category' => 'Kemasan', 'base' => 'pcs', 'uoms' => [['pack', 50]], 'min' => 500, 'cost' => 1200, 'stock' => 5000],
            ['code' => 'KMS-002', 'name' => 'Cup Plastik 16oz', 'category' => 'Kemasan', 'base' => 'pcs', 'uoms' => [['pack', 50]], 'min' => 500, 'cost' => 900, 'stock' => 4000],
            ['code' => 'KMS-003', 'name' => 'Sedotan', 'category' => 'Kemasan', 'base' => 'pcs', 'uoms' => [['pack', 100]], 'min' => 1000, 'cost' => 150, 'stock' => 6000],
        ];
    }
}
