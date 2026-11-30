<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Models\DiningTable;
use App\Modules\Menu\Models\MenuCategory;
use App\Modules\Menu\Models\MenuItem;
use App\Modules\Pos\Models\Order;
use App\Modules\Pos\Models\OrderItem;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class KitchenFloorPlanTest extends TestCase
{
    use RefreshDatabase;

    private Branch $branch;

    private User $kasir;

    private User $kitchen;

    protected function setUp(): void
    {
        parent::setUp();

        // routes/pos-advanced.php belum didaftarkan di bootstrap/app.php.
        Route::prefix('api')->middleware('api')->group(base_path('routes/pos-advanced.php'));

        $this->seed(RolePermissionSeeder::class);

        $this->branch = Branch::factory()->create();

        $this->kasir = User::factory()->create([
            'branch_id' => $this->branch->id,
            'is_active' => true,
        ]);
        $this->kasir->assignRole('kasir');

        $this->kitchen = User::factory()->create([
            'branch_id' => $this->branch->id,
            'is_active' => true,
        ]);
        $this->kitchen->assignRole('kitchen');
    }

    private function menuItem(string $category = 'Nasi'): MenuItem
    {
        $cat = MenuCategory::firstOrCreate(['name' => $category]);

        return MenuItem::create([
            'category_id' => $cat->id,
            'name' => 'Item '.fake()->unique()->numberBetween(1, 100000),
            'price' => 25_000,
            'is_available' => true,
        ]);
    }

    private function order(array $attributes = []): Order
    {
        return Order::create(array_merge([
            'code' => 'INV-T-'.strtoupper(Str::random(8)),
            'branch_id' => $this->branch->id,
            'user_id' => $this->kasir->id,
            'type' => 'dine_in',
            'status' => 'open',
            'guest_count' => 2,
        ], $attributes));
    }

    private function item(Order $order, array $attributes = []): OrderItem
    {
        $menuItem = $this->menuItem();

        return OrderItem::create(array_merge([
            'order_id' => $order->id,
            'menu_item_id' => $menuItem->id,
            'name' => $menuItem->name,
            'unit_price' => 25_000,
            'base_price' => 25_000,
            'qty' => 1,
            'line_total' => 25_000,
            'discount_total' => 0,
        ], $attributes));
    }

    public function test_queue_only_returns_items_queued_or_cooking(): void
    {
        $table = DiningTable::create([
            'branch_id' => $this->branch->id,
            'code' => 'A1',
            'capacity' => 4,
            'area' => 'indoor',
        ]);

        $active = $this->order(['table_id' => $table->id]);
        $this->item($active, ['kitchen_status' => 'queued']);
        $this->item($active, ['kitchen_status' => 'served', 'ready_at' => now()]);

        // Order semua itemnya sudah served → tidak boleh muncul.
        $done = $this->order(['status' => 'paid']);
        $this->item($done, ['kitchen_status' => 'served']);

        // Void → tidak boleh muncul walau item queued.
        $void = $this->order(['status' => 'void']);
        $this->item($void, ['kitchen_status' => 'queued']);

        Sanctum::actingAs($this->kitchen, ['*']);

        $response = $this->getJson('/api/kitchen/queue?branch_id='.$this->branch->id)->assertOk();

        $response->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.order_id', $active->id)
            ->assertJsonPath('data.0.table.code', 'A1')
            ->assertJsonCount(1, 'data.0.items')
            ->assertJsonPath('data.0.items.0.kitchen_status', 'queued')
            ->assertJsonPath('data.0.items.0.next_status', 'cooking');

        $this->assertIsInt($response->json('data.0.aging_seconds'));
        $this->assertSame(1, $response->json('meta.total_items'));
    }

    public function test_advance_moves_status_and_sets_station_from_category(): void
    {
        $order = $this->order();
        $drink = $this->item($order, [
            'menu_item_id' => $this->menuItem('Minuman')->id,
            'kitchen_status' => 'queued',
        ]);

        Sanctum::actingAs($this->kitchen, ['*']);

        $this->patchJson("/api/kitchen/items/{$drink->id}", ['status' => 'cooking'])
            ->assertOk()
            ->assertJsonPath('data.kitchen_status', 'cooking')
            ->assertJsonPath('data.station', 'bar');

        $drink->refresh();
        $this->assertNotNull($drink->started_at);

        $this->patchJson("/api/kitchen/items/{$drink->id}", ['status' => 'ready'])
            ->assertOk()
            ->assertJsonPath('data.kitchen_status', 'ready');

        $this->assertNotNull($drink->fresh()->ready_at);

        // Idempoten: status sama tidak error.
        $this->patchJson("/api/kitchen/items/{$drink->id}", ['status' => 'ready'])->assertOk();

        // Lompat status ditolak.
        $this->patchJson("/api/kitchen/items/{$drink->id}", ['status' => 'cooking'])
            ->assertStatus(422);
    }

    public function test_food_item_goes_to_kitchen_station(): void
    {
        $order = $this->order();
        $food = $this->item($order, ['kitchen_status' => 'queued']);

        Sanctum::actingAs($this->kitchen, ['*']);

        $this->patchJson("/api/kitchen/items/{$food->id}", ['status' => 'cooking'])
            ->assertOk()
            ->assertJsonPath('data.station', 'kitchen');
    }

    public function test_floor_plan_returns_summary(): void
    {
        $this->table('A1', 'available');
        $this->table('A2', 'occupied');
        $this->table('B1', 'dirty');
        $this->table('B2', 'bill_printed');

        Sanctum::actingAs($this->kasir, ['*']);

        $this->getJson('/api/floor-plan?branch_id='.$this->branch->id)
            ->assertOk()
            ->assertJsonCount(4, 'data')
            ->assertJsonPath('meta.summary.total', 4)
            ->assertJsonPath('meta.summary.available', 1)
            ->assertJsonPath('meta.summary.occupied', 1)
            ->assertJsonPath('meta.summary.dirty', 1)
            ->assertJsonPath('meta.summary.bill_printed', 1);
    }

    public function test_occupy_release_clean_lifecycle(): void
    {
        $table = $this->table('C1', 'available');
        $order = $this->order(['table_id' => $table->id]);

        Sanctum::actingAs($this->kasir, ['*']);

        $this->postJson("/api/floor-plan/tables/{$table->id}/occupy", [
            'pax' => 3,
            'order_id' => $order->id,
        ])->assertOk()
            ->assertJsonPath('data.status', 'occupied')
            ->assertJsonPath('data.pax', 3)
            ->assertJsonPath('data.current_order_code', $order->code);

        // Sudah terisi → tidak bisa occupy lagi.
        $this->postJson("/api/floor-plan/tables/{$table->id}/occupy", ['pax' => 2])
            ->assertStatus(422);

        $this->postJson("/api/floor-plan/tables/{$table->id}/release")
            ->assertOk()
            ->assertJsonPath('data.status', 'dirty');

        $this->postJson("/api/floor-plan/tables/{$table->id}/clean")
            ->assertOk()
            ->assertJsonPath('data.status', 'available')
            ->assertJsonPath('data.pax', 0);
    }

    public function test_status_patch_rejects_invalid_transition(): void
    {
        $table = $this->table('D1', 'available');

        Sanctum::actingAs($this->kasir, ['*']);

        // available -> bill_printed tidak masuk akal.
        $this->patchJson("/api/floor-plan/tables/{$table->id}", ['status' => 'bill_printed'])
            ->assertStatus(422);

        $this->patchJson("/api/floor-plan/tables/{$table->id}", ['status' => 'occupied', 'pax' => 2])
            ->assertOk()
            ->assertJsonPath('data.status', 'occupied');
    }

    private function table(string $code, string $status): DiningTable
    {
        return DiningTable::create([
            'branch_id' => $this->branch->id,
            'code' => $code,
            'capacity' => 4,
            'area' => 'indoor',
            'status' => $status,
            'pax' => $status === 'occupied' ? 2 : 0,
            'occupied_at' => $status === 'occupied' ? now()->subMinutes(15) : null,
        ]);
    }
}
