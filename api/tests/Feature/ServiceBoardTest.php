<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Menu\Models\MenuCategory;
use App\Modules\Menu\Models\MenuItem;
use App\Modules\Pos\Models\Order;
use App\Modules\Pos\Models\OrderItem;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ServiceBoardTest extends TestCase
{
    use RefreshDatabase;

    public function test_ready_items_appear_and_served_records_waiter(): void
    {
        $this->seed(RolePermissionSeeder::class);

        $branch = Branch::factory()->create();
        $waiter = User::factory()->create(['branch_id' => $branch->id, 'is_active' => true]);
        $waiter->assignRole('waiter');

        $category = MenuCategory::create(['name' => 'Minuman']);
        $menu = MenuItem::create(['category_id' => $category->id, 'name' => 'Es Teh', 'price' => 10_000]);

        $order = Order::create([
            'code' => 'INV-TEST-0001',
            'branch_id' => $branch->id,
            'user_id' => $waiter->id,
            'type' => 'dine_in',
            'status' => 'paid',
            'grand_total' => 10_000,
            'subtotal' => 10_000,
        ]);

        $item = OrderItem::create([
            'order_id' => $order->id,
            'menu_item_id' => $menu->id,
            'name' => 'Es Teh',
            'unit_price' => 10_000,
            'base_price' => 10_000,
            'qty' => 1,
            'line_total' => 10_000,
            'kitchen_status' => 'ready',
            'station' => 'bar',
            'ready_at' => now(),
        ]);

        Sanctum::actingAs($waiter, ['*']);

        $this->getJson('/api/service/ready')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Es Teh')
            ->assertJsonPath('data.0.station', 'bar');

        $this->patchJson("/api/service/items/{$item->id}/served")
            ->assertOk()
            ->assertJsonPath('data.served_by', $waiter->name);

        $this->assertDatabaseHas('order_items', [
            'id' => $item->id,
            'kitchen_status' => 'served',
            'served_by' => $waiter->id,
        ]);

        $this->getJson('/api/service/history')
            ->assertOk()
            ->assertJsonPath('data.0.served_by', $waiter->name)
            ->assertJsonPath('data.0.order_code', 'INV-TEST-0001');
    }
}
