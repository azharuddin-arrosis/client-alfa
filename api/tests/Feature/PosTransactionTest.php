<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Menu\Models\MenuCategory;
use App\Modules\Menu\Models\MenuItem;
use App\Modules\Pos\Models\Voucher;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PosTransactionTest extends TestCase
{
    use RefreshDatabase;

    private Branch $branch;

    private User $kasir;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(\Database\Seeders\VoucherSeeder::class);

        $this->branch = Branch::factory()->create([
            'service_rate' => 5,
            'tax_rate' => 10,
        ]);

        $this->kasir = User::factory()->create([
            'branch_id' => $this->branch->id,
            'is_active' => true,
        ]);
        $this->kasir->assignRole('kasir');

        Sanctum::actingAs($this->kasir->fresh(), ['*']);
    }

    private function menuItem(int $price = 50_000, array $attributes = []): MenuItem
    {
        $category = MenuCategory::firstOrCreate(['name' => 'Nasi']);

        return MenuItem::create(array_merge([
            'category_id' => $category->id,
            'name' => 'Nasi Uji '.fake()->unique()->numberBetween(1, 9999),
            'price' => $price,
            'is_available' => true,
        ], $attributes));
    }

    private function openShift(int $float = 500_000): array
    {
        $response = $this->postJson('/api/shifts', [
            'branch_id' => $this->branch->id,
            'opening_float' => $float,
        ])->assertCreated();

        return $response->json('data');
    }

    public function test_kasir_can_open_shift_and_current_returns_it(): void
    {
        $shift = $this->openShift(300_000);

        $this->getJson('/api/shifts/current')
            ->assertOk()
            ->assertJsonPath('data.id', $shift['id'])
            ->assertJsonPath('data.status', 'open')
            ->assertJsonPath('data.opening_float', 300_000);
    }

    public function test_cannot_open_two_shifts_at_once(): void
    {
        $this->openShift();

        $this->postJson('/api/shifts', [
            'branch_id' => $this->branch->id,
            'opening_float' => 100_000,
        ])->assertStatus(422);
    }

    public function test_order_totals_are_computed_server_side_with_promo(): void
    {
        $item = $this->menuItem(50_000, [
            'promo_type' => 'percent',
            'promo_value' => 20,
            'promo_label' => 'Promo Uji',
        ]);

        $response = $this->postJson('/api/orders', [
            'branch_id' => $this->branch->id,
            'type' => 'dine_in',
            'items' => [
                ['menu_item_id' => $item->id, 'qty' => 2, 'note' => 'tanpa sambal'],
            ],
        ])->assertCreated();

        // 2 x 40.000 = 80.000 ; service 5% = 4.000 ; PB1 10% dari 84.000 = 8.400
        $response
            ->assertJsonPath('data.subtotal', 80_000)
            ->assertJsonPath('data.discount_total', 20_000)
            ->assertJsonPath('data.service_total', 4_000)
            ->assertJsonPath('data.tax_total', 8_400)
            ->assertJsonPath('data.grand_total', 92_400)
            ->assertJsonPath('data.status', 'open');
    }

    public function test_cash_payment_sets_paid_status_and_change(): void
    {
        $item = $this->menuItem(50_000);
        $order = $this->postJson('/api/orders', [
            'branch_id' => $this->branch->id,
            'type' => 'takeaway',
            'items' => [['menu_item_id' => $item->id, 'qty' => 1]],
        ])->json('data');

        $this->postJson("/api/orders/{$order['id']}/payments", [
            'method' => 'tunai',
            'amount' => $order['grand_total'],
            'tendered' => 100_000,
        ])
            ->assertOk()
            ->assertJsonPath('data.status', 'paid')
            ->assertJsonPath('data.payments.0.change_amount', 100_000 - $order['grand_total']);
    }

    public function test_payment_less_than_total_is_rejected(): void
    {
        $item = $this->menuItem(50_000);
        $order = $this->postJson('/api/orders', [
            'branch_id' => $this->branch->id,
            'type' => 'takeaway',
            'items' => [['menu_item_id' => $item->id, 'qty' => 1]],
        ])->json('data');

        $this->postJson("/api/orders/{$order['id']}/payments", [
            'method' => 'tunai',
            'amount' => 1_000,
            'tendered' => 1_000,
        ])->assertStatus(422);
    }

    public function test_unavailable_item_cannot_be_sold(): void
    {
        $item = $this->menuItem(50_000, ['is_available' => false]);

        $this->postJson('/api/orders', [
            'branch_id' => $this->branch->id,
            'type' => 'takeaway',
            'items' => [['menu_item_id' => $item->id, 'qty' => 1]],
        ])->assertStatus(422);
    }

    public function test_blind_close_computes_expected_cash_and_difference(): void
    {
        $shift = $this->openShift(200_000);
        $item = $this->menuItem(50_000);

        $order = $this->postJson('/api/orders', [
            'branch_id' => $this->branch->id,
            'shift_id' => $shift['id'],
            'type' => 'dine_in',
            'items' => [['menu_item_id' => $item->id, 'qty' => 1]],
        ])->json('data');

        $this->postJson("/api/orders/{$order['id']}/payments", [
            'method' => 'tunai',
            'amount' => $order['grand_total'],
            'tendered' => $order['grand_total'],
        ])->assertOk();

        // petty cash keluar 20.000
        $this->postJson("/api/shifts/{$shift['id']}/cash-movements", [
            'type' => 'out',
            'amount' => 20_000,
            'reason' => 'beli es batu',
        ])->assertCreated();

        $expected = 200_000 + $order['grand_total'] - 20_000;
        $counted = $expected - 5_000;

        $this->postJson("/api/shifts/{$shift['id']}/close", [
            'counted_cash' => $counted,
        ])
            ->assertOk()
            ->assertJsonPath('data.status', 'closed')
            ->assertJsonPath('data.expected_cash', $expected)
            ->assertJsonPath('data.difference', -5_000)
            ->assertJsonPath('data.summary.paid_count', 1);
    }

    public function test_catalog_only_returns_items_available_at_branch(): void
    {
        $available = $this->menuItem(30_000);
        $notInBranch = $this->menuItem(30_000);

        $available->branches()->attach($this->branch->id, ['is_available' => true]);

        $response = $this->getJson('/api/pos/catalog?branch_id='.$this->branch->id)->assertOk();

        $names = collect($response->json('data'))->flatMap(fn ($category) => $category['items'])->pluck('name');

        $this->assertTrue($names->contains($available->name));
        $this->assertFalse($names->contains($notInBranch->name));
    }

    public function test_catalog_returns_addon_suggestions(): void
    {
        $main = $this->menuItem(40_000);
        $drink = $this->menuItem(10_000);

        $main->addons()->attach($drink->id, ['sort_order' => 0]);
        $main->branches()->attach($this->branch->id, ['is_available' => true]);
        $drink->branches()->attach($this->branch->id, ['is_available' => true]);

        $response = $this->getJson('/api/pos/catalog?branch_id='.$this->branch->id)->assertOk();

        $items = collect($response->json('data'))->flatMap(fn ($category) => $category['items']);
        $row = $items->firstWhere('id', $main->id);

        $this->assertNotNull($row);
        $this->assertSame($drink->id, $row['addons'][0]['id']);
        $this->assertSame(10_000, $row['addons'][0]['price']);
    }

    public function test_addon_is_priced_as_separate_line(): void
    {
        $main = $this->menuItem(40_000);
        $drink = $this->menuItem(10_000);

        $response = $this->postJson('/api/orders', [
            'branch_id' => $this->branch->id,
            'type' => 'takeaway',
            'items' => [
                ['menu_item_id' => $main->id, 'qty' => 1],
                ['menu_item_id' => $drink->id, 'qty' => 1, 'note' => 'Add-on: '.$main->name],
            ],
        ])->assertCreated();

        // 50.000 + service 2.500 + PB1 5.250 = 57.750 → dibulatkan ke 57.800
        $response
            ->assertJsonPath('data.subtotal', 50_000)
            ->assertJsonPath('data.rounding_total', 50)
            ->assertJsonPath('data.grand_total', 57_800)
            ->assertJsonCount(2, 'data.items');
    }

    public function test_voucher_check_returns_discount(): void
    {
        Voucher::updateOrCreate(['code' => 'HEMAT10'], [
            'label' => 'Diskon 10%',
            'type' => 'percent',
            'value' => 10,
            'min_purchase' => 50_000,
            'max_discount' => 15_000,
            'is_active' => true,
        ]);

        $this->postJson('/api/vouchers/check', ['code' => 'hemat10', 'subtotal' => 100_000])
            ->assertOk()
            ->assertJsonPath('data.code', 'HEMAT10')
            ->assertJsonPath('data.discount', 10_000);
    }

    private function managerPin(): string
    {
        $manager = User::factory()->create([
            'branch_id' => $this->branch->id,
            'is_active' => true,
            'pin_hash' => bcrypt('9999'),
        ]);
        $manager->assignRole('branch_manager');

        return '9999';
    }

    public function test_manual_discount_requires_manager_pin(): void
    {
        $item = $this->menuItem(100_000);

        $this->postJson('/api/orders', [
            'branch_id' => $this->branch->id,
            'type' => 'takeaway',
            'manual_discount' => 5_000,
            'items' => [['menu_item_id' => $item->id, 'qty' => 1]],
        ])->assertStatus(422)->assertJsonValidationErrors('approval_pin');
    }

    public function test_void_requires_manager_pin(): void
    {
        $item = $this->menuItem(50_000);
        $order = $this->postJson('/api/orders', [
            'branch_id' => $this->branch->id,
            'type' => 'takeaway',
            'items' => [['menu_item_id' => $item->id, 'qty' => 1]],
        ])->json('data');

        $this->postJson("/api/orders/{$order['id']}/void", ['reason' => 'batal'])
            ->assertStatus(422);

        $pin = $this->managerPin();

        $this->postJson("/api/orders/{$order['id']}/void", [
            'reason' => 'batal',
            'approval_pin' => $pin,
        ])->assertOk()->assertJsonPath('data.status', 'void');
    }

    public function test_voucher_and_manual_discount_reduce_grand_total(): void
    {
        $pin = $this->managerPin();
        $item = $this->menuItem(100_000);

        $response = $this->postJson('/api/orders', [
            'branch_id' => $this->branch->id,
            'type' => 'takeaway',
            'voucher_code' => 'NGOPI5K',
            'manual_discount' => 5_000,
            'manual_discount_reason' => 'kompensasi lambat',
            'approval_pin' => $pin,
            'items' => [['menu_item_id' => $item->id, 'qty' => 1]],
        ])->assertCreated();

        // 100.000 + service 5.000 + PB1 10.500 = 115.500
        // voucher 5.000 + manual 5.000 → 105.500 (sudah kelipatan 100)
        $response
            ->assertJsonPath('data.subtotal', 100_000)
            ->assertJsonPath('data.voucher_discount', 5_000)
            ->assertJsonPath('data.manual_discount', 5_000)
            ->assertJsonPath('data.grand_total', 105_500);
    }

    public function test_invalid_voucher_is_rejected(): void
    {
        $item = $this->menuItem(50_000);

        $this->postJson('/api/orders', [
            'branch_id' => $this->branch->id,
            'type' => 'takeaway',
            'voucher_code' => 'TIDAKADA',
            'items' => [['menu_item_id' => $item->id, 'qty' => 1]],
        ])->assertStatus(422);
    }
}
