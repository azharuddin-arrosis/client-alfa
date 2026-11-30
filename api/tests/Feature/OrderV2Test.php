<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Models\DiningTable;
use App\Modules\Menu\Models\MenuCategory;
use App\Modules\Menu\Models\MenuItem;
use App\Modules\Menu\Models\MenuVariantGroup;
use App\Modules\Pos\Models\Order;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Order v2: varian, split/merge bill, split payment, table session, order events.
 *
 * routes/order-v2.php sengaja belum terdaftar di bootstrap/app.php, jadi test
 * mendaftarkannya sendiri (meniru langkah pendaftaran manual di produksi).
 */
class OrderV2Test extends TestCase
{
    use RefreshDatabase;

    private Branch $branch;

    private User $manager;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);

        Route::middleware('api')->prefix('api')->group(base_path('routes/order-v2.php'));

        // rounding_to = 0 supaya grand_total = subtotal + service + pajak (tepat).
        $this->branch = Branch::factory()->create([
            'service_rate' => 5,
            'tax_rate' => 10,
            'rounding_to' => 0,
        ]);

        $this->manager = User::factory()->create([
            'branch_id' => $this->branch->id,
            'is_active' => true,
        ]);
        $this->manager->assignRole('branch_manager');

        Sanctum::actingAs($this->manager->fresh(), ['*']);
    }

    private function menuItem(int $price = 50_000, array $attributes = []): MenuItem
    {
        $category = MenuCategory::firstOrCreate(['name' => 'Nasi']);

        return MenuItem::create(array_merge([
            'category_id' => $category->id,
            'name' => 'Menu Uji '.fake()->unique()->numberBetween(1, 99999),
            'price' => $price,
            'is_available' => true,
        ], $attributes));
    }

    private function createOrder(array $items, array $extra = []): array
    {
        return $this->postJson('/api/orders', array_merge([
            'branch_id' => $this->branch->id,
            'type' => 'dine_in',
            'items' => $items,
        ], $extra))->assertCreated()->json('data');
    }

    private function groupFor(MenuItem $item, string $name = 'Ukuran', array $options = []): MenuVariantGroup
    {
        $group = $this->postJson("/api/menu/items/{$item->id}/variant-groups", [
            'name' => $name,
            'required' => true,
            'min_select' => 1,
            'max_select' => 1,
        ])->assertCreated()->json('data');

        $created = MenuVariantGroup::query()->findOrFail($group['id']);

        foreach ($options as $index => $option) {
            $this->postJson("/api/menu/variant-groups/{$group['id']}/options", array_merge([
                'name' => $option['name'],
                'price_delta' => $option['price_delta'],
                'sort_order' => $index,
            ], $option))->assertCreated();
        }

        return $created;
    }

    public function test_split_by_items_sums_to_grand_total(): void
    {
        $first = $this->menuItem(50_000);
        $second = $this->menuItem(30_000);

        $order = $this->createOrder([
            ['menu_item_id' => $first->id, 'qty' => 1],
            ['menu_item_id' => $second->id, 'qty' => 1],
        ]);

        // subtotal 80.000 + service 4.000 + PB1 8.400 = 92.400
        $this->assertSame(92_400, $order['grand_total']);

        $splits = $this->postJson("/api/orders/{$order['id']}/split", [
            'type' => 'item',
            'items' => [
                ['item_id' => $order['items'][0]['id'], 'qty' => 1, 'label' => 'Budi'],
                ['item_id' => $order['items'][1]['id'], 'qty' => 1, 'label' => 'Siti'],
            ],
        ])->assertCreated()->json('data');

        $this->assertCount(2, $splits);
        $this->assertSame(92_400, array_sum(array_column($splits, 'amount')));

        $this->getJson("/api/orders/{$order['id']}/splits")
            ->assertOk()
            ->assertJsonPath('meta.splits_total', 92_400);
    }

    public function test_split_by_seat_uses_seat_items_and_covers_total(): void
    {
        $first = $this->menuItem(50_000);
        $second = $this->menuItem(30_000);

        $order = $this->createOrder([
            ['menu_item_id' => $first->id, 'qty' => 1, 'seat_no' => 1],
            ['menu_item_id' => $second->id, 'qty' => 1, 'seat_no' => 2],
        ]);

        $splits = $this->postJson("/api/orders/{$order['id']}/split", [
            'type' => 'seat',
            'seats' => [
                ['seat_no' => 1, 'label' => 'Tamu 1'],
                ['seat_no' => 2, 'label' => 'Tamu 2'],
            ],
        ])->assertCreated()->json('data');

        $this->assertSame(92_400, array_sum(array_column($splits, 'amount')));
        $this->assertSame('seat', $splits[0]['type']);
    }

    public function test_split_custom_rejects_total_above_grand_total(): void
    {
        $item = $this->menuItem(50_000);
        $order = $this->createOrder([['menu_item_id' => $item->id, 'qty' => 1]]);

        $this->postJson("/api/orders/{$order['id']}/split", [
            'type' => 'custom',
            'custom' => [
                ['label' => 'A', 'amount' => $order['grand_total']],
                ['label' => 'B', 'amount' => 1],
            ],
        ])->assertStatus(422)->assertJsonValidationErrors('custom');

        $splits = $this->postJson("/api/orders/{$order['id']}/split", [
            'type' => 'custom',
            'custom' => [
                ['label' => 'A', 'amount' => 20_000],
                ['label' => 'B', 'amount' => 10_000],
            ],
        ])->assertCreated()->json('data');

        $this->assertSame(30_000, array_sum(array_column($splits, 'amount')));
    }

    public function test_merge_moves_items_and_totals_and_voids_source(): void
    {
        $item = $this->menuItem(50_000);
        $second = $this->menuItem(30_000);

        $primary = $this->createOrder([['menu_item_id' => $item->id, 'qty' => 1]]);
        $source = $this->createOrder([['menu_item_id' => $second->id, 'qty' => 1]]);

        $merged = $this->postJson("/api/orders/{$primary['id']}/merge", [
            'order_ids' => [$source['id']],
        ])->assertOk()->json('data');

        $this->assertSame(2, $merged['item_count']);
        $this->assertSame($primary['grand_total'] + $source['grand_total'], $merged['grand_total']);
        $this->assertSame($primary['subtotal'] + $source['subtotal'], $merged['subtotal']);

        $this->getJson("/api/orders/{$source['id']}")
            ->assertOk()
            ->assertJsonPath('data.status', 'void')
            ->assertJsonPath('data.void_reason', 'merged')
            ->assertJsonPath('data.parent_order_id', $primary['id']);
    }

    public function test_variant_adds_price_to_unit_and_subtotal(): void
    {
        $item = $this->menuItem(50_000);
        $group = $this->groupFor($item, 'Ukuran', [
            ['name' => 'Reguler', 'price_delta' => 0, 'is_default' => true],
            ['name' => 'Large', 'price_delta' => 8_000],
        ]);

        $large = $group->options()->where('name', 'Large')->firstOrFail();

        $order = $this->createOrder([
            ['menu_item_id' => $item->id, 'qty' => 2, 'variant_option_ids' => [$large->id]],
        ]);

        $this->assertSame(58_000, $order['items'][0]['unit_price']);
        $this->assertSame(16_000, $order['items'][0]['variants_total']);
        $this->assertSame(116_000, $order['subtotal']);
        $this->assertSame(116_000, $order['items'][0]['line_total']);
        // 116.000 + service 5.800 + PB1 12.180 = 133.980
        $this->assertSame(133_980, $order['grand_total']);
        $this->assertSame('Large', $order['items'][0]['variant_summary'][0]['option']);
    }

    public function test_required_variant_must_be_selected(): void
    {
        $item = $this->menuItem(50_000);
        $this->groupFor($item, 'Ukuran', [['name' => 'Large', 'price_delta' => 8_000]]);

        $this->postJson('/api/orders', [
            'branch_id' => $this->branch->id,
            'type' => 'takeaway',
            'items' => [['menu_item_id' => $item->id, 'qty' => 1]],
        ])->assertStatus(422)->assertJsonValidationErrors('items');
    }

    public function test_split_payment_across_guests_marks_splits_and_order_paid(): void
    {
        $first = $this->menuItem(50_000);
        $second = $this->menuItem(50_000);

        $order = $this->createOrder([
            ['menu_item_id' => $first->id, 'qty' => 1],
            ['menu_item_id' => $second->id, 'qty' => 1],
        ]);

        $splits = $this->postJson("/api/orders/{$order['id']}/split", [
            'type' => 'item',
            'items' => [
                ['item_id' => $order['items'][0]['id'], 'qty' => 1, 'label' => 'Budi'],
                ['item_id' => $order['items'][1]['id'], 'qty' => 1, 'label' => 'Siti'],
            ],
        ])->assertCreated()->json('data');

        $this->postJson("/api/orders/{$order['id']}/payments", [
            'method' => 'tunai',
            'amount' => $splits[0]['amount'],
            'tendered' => $splits[0]['amount'] + 10_000,
            'split_id' => $splits[0]['id'],
            'guest_label' => 'Budi',
        ])->assertOk()->assertJsonPath('data.status', 'open');

        $this->postJson("/api/orders/{$order['id']}/payments", [
            'method' => 'qris',
            'amount' => $splits[1]['amount'],
            'split_id' => $splits[1]['id'],
            'guest_label' => 'Siti',
        ])->assertOk()->assertJsonPath('data.status', 'paid');

        $detail = $this->getJson("/api/orders/{$order['id']}/splits")->assertOk()->json();

        $this->assertSame('paid', $detail['data'][0]['status']);
        $this->assertSame('paid', $detail['data'][1]['status']);
        $this->assertSame($order['grand_total'], $detail['meta']['paid_total']);

        $this->getJson("/api/orders/{$order['id']}")
            ->assertOk()
            ->assertJsonPath('data.payments.0.guest_label', 'Budi')
            ->assertJsonPath('data.payments.1.guest_label', 'Siti');
    }

    public function test_table_session_occupies_then_marks_table_dirty(): void
    {
        $table = DiningTable::create([
            'branch_id' => $this->branch->id,
            'code' => 'A-01',
            'capacity' => 4,
            'area' => 'indoor',
            'is_active' => true,
        ]);

        $session = $this->postJson('/api/table-sessions', [
            'branch_id' => $this->branch->id,
            'table_id' => $table->id,
            'pax' => 3,
        ])->assertCreated()->json('data');

        $this->assertSame('open', $session['status']);
        $this->assertSame('occupied', $session['table_status']);
        $this->assertSame('occupied', $table->fresh()->status);
        $this->assertSame(3, (int) $table->fresh()->pax);

        $this->postJson("/api/table-sessions/{$session['id']}/close")
            ->assertOk()
            ->assertJsonPath('data.status', 'closed')
            ->assertJsonPath('data.table_status', 'dirty');

        $this->assertSame('dirty', $table->fresh()->status);
        $this->assertNull($table->fresh()->current_order_id);
    }

    public function test_order_events_are_recorded_for_create_split_and_pay(): void
    {
        $item = $this->menuItem(50_000);
        $order = $this->createOrder([['menu_item_id' => $item->id, 'qty' => 1]]);

        $this->postJson("/api/orders/{$order['id']}/split", [
            'type' => 'custom',
            'custom' => [['label' => 'A', 'amount' => 10_000]],
        ])->assertCreated();

        $this->postJson("/api/orders/{$order['id']}/payments", [
            'method' => 'tunai',
            'amount' => $order['grand_total'],
            'tendered' => $order['grand_total'],
        ])->assertOk()->assertJsonPath('data.status', 'paid');

        $types = collect($this->getJson("/api/orders/{$order['id']}/events")->assertOk()->json('data'))
            ->pluck('type');

        $this->assertTrue($types->contains('created'));
        $this->assertTrue($types->contains('split'));
        $this->assertTrue($types->contains('paid'));

        $this->assertSame('paid', Order::query()->findOrFail($order['id'])->status);
    }
}
