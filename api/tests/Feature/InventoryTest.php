<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Models\StockLevel;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\StockService;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InventoryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
    }

    private function userWithRole(string $role, ?Branch $branch = null): User
    {
        $user = User::factory()->create(['branch_id' => $branch?->id, 'is_active' => true]);
        $user->assignRole($role);

        return $user->fresh();
    }

    private function warehouse(?Branch $branch = null): Warehouse
    {
        $branch ??= Branch::factory()->create();

        return Warehouse::create([
            'branch_id' => $branch->id,
            'code' => 'GD-'.$branch->id,
            'name' => 'Gudang Uji',
            'type' => 'central',
            'is_active' => true,
        ]);
    }

    private function item(string $code = 'ITM-001', string $baseUom = 'g', float $minStock = 0): InventoryItem
    {
        return InventoryItem::create([
            'code' => $code,
            'name' => 'Bahan '.$code,
            'base_uom' => $baseUom,
            'min_stock' => $minStock,
            'average_cost' => 100,
        ]);
    }

    public function test_adjust_increases_stock(): void
    {
        $warehouse = $this->warehouse();
        $item = $this->item();
        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->postJson('/api/inventory/stock/adjust', [
            'warehouse_id' => $warehouse->id,
            'item_id' => $item->id,
            'qty' => 10,
            'note' => 'Koreksi awal',
        ])
            ->assertCreated()
            ->assertJsonPath('data.type', 'adjust')
            ->assertJsonPath('data.qty_before', '0.000')
            ->assertJsonPath('data.qty_after', '10.000');

        $level = StockLevel::where('warehouse_id', $warehouse->id)->where('item_id', $item->id)->first();
        $this->assertSame(0, bccomp((string) $level->qty, '10', 3));
        $this->assertDatabaseHas('stock_mutations', ['item_id' => $item->id, 'type' => 'adjust']);
    }

    public function test_waste_rejects_more_than_available_stock(): void
    {
        $warehouse = $this->warehouse();
        $item = $this->item();
        app(StockService::class)->mutate($warehouse, $item, 'grn_in', 5, unitCost: 100);

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->postJson('/api/inventory/stock/waste', [
            'warehouse_id' => $warehouse->id,
            'item_id' => $item->id,
            'qty' => 10,
            'reason_code' => 'RUSAK',
        ])->assertStatus(422)->assertJsonValidationErrors('qty');

        $level = StockLevel::where('warehouse_id', $warehouse->id)->where('item_id', $item->id)->first();
        $this->assertSame(0, bccomp((string) $level->qty, '5', 3));
    }

    public function test_negative_stock_is_allowed_for_sales_stock_out(): void
    {
        $warehouse = $this->warehouse();
        $item = $this->item();
        $service = app(StockService::class);

        $mutation = $service->mutate($warehouse, $item, 'stock_out', -3, allowNegative: true);

        $this->assertSame(0, bccomp((string) $mutation->qty_after, '-3', 3));
        $this->assertSame(0, bccomp($service->currentQty($warehouse, $item), '-3', 3));
    }

    public function test_uom_conversion_to_base_is_correct(): void
    {
        $item = $this->item('BRG-001', 'g');
        $item->uoms()->create(['uom' => 'kg', 'factor' => 1000, 'is_base' => false]);

        $service = app(StockService::class);

        $this->assertSame(0, bccomp($service->convertToBase($item, 'kg', 1.5), '1500', 3));
        $this->assertSame(0, bccomp($service->convertToBase($item, 'g', 250), '250', 3));
    }

    public function test_items_filter_and_pagination(): void
    {
        foreach (range(1, 5) as $number) {
            $this->item('BRG-00'.$number);
        }
        $this->item('MIN-001');

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->getJson('/api/inventory/items?q=BRG&per_page=2&page=2')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.current_page', 2)
            ->assertJsonPath('meta.last_page', 3)
            ->assertJsonPath('meta.total', 5);
    }

    public function test_kasir_cannot_adjust_stock(): void
    {
        $branch = Branch::factory()->create();
        $warehouse = $this->warehouse($branch);
        $item = $this->item();

        Sanctum::actingAs($this->userWithRole('kasir', $branch), ['*']);

        $this->postJson('/api/inventory/stock/adjust', [
            'warehouse_id' => $warehouse->id,
            'item_id' => $item->id,
            'qty' => 1,
        ])->assertForbidden();
    }
}
