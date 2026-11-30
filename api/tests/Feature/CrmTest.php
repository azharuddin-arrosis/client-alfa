<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Crm\Models\Customer;
use App\Modules\Pos\Models\Order;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CrmTest extends TestCase
{
    use RefreshDatabase;

    private Branch $branch;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolePermissionSeeder::class);

        // Route file sengaja belum didaftarkan di bootstrap/app.php → daftar di sini untuk test.
        Route::middleware('api')->prefix('api')->group(base_path('routes/crm.php'));

        $this->branch = Branch::factory()->create();
    }

    private function makeUser(string $role, ?Branch $branch = null): User
    {
        $user = User::factory()->create([
            'branch_id' => $branch?->id,
            'is_active' => true,
        ]);
        $user->assignRole($role);

        return $user->fresh();
    }

    private function makeOrder(int $grandTotal, ?User $user = null): Order
    {
        $user ??= $this->makeUser('kasir', $this->branch);

        return Order::create([
            'code' => 'INV-TEST-'.uniqid(),
            'branch_id' => $this->branch->id,
            'user_id' => $user->id,
            'status' => 'paid',
            'subtotal' => $grandTotal,
            'grand_total' => $grandTotal,
        ]);
    }

    private function makeCustomer(int $points = 0): Customer
    {
        return Customer::create([
            'name' => 'Pelanggan Uji',
            'phone' => '0812'.random_int(10000000, 99999999),
            'loyalty_points' => $points,
            'is_active' => true,
        ]);
    }

    public function test_can_create_and_find_customer_by_phone(): void
    {
        Sanctum::actingAs($this->makeUser('owner'), ['*']);

        $this->postJson('/api/customers', [
            'name' => 'Budi Santoso',
            'phone' => '081299990001',
            'email' => 'budi@test.local',
        ])->assertCreated()
            ->assertJsonPath('data.phone', '081299990001')
            ->assertJsonPath('data.loyalty_points', 0);

        $this->getJson('/api/customers?q=081299990001')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Budi Santoso');
    }

    public function test_customer_phone_must_be_unique(): void
    {
        Sanctum::actingAs($this->makeUser('owner'), ['*']);

        Customer::create(['name' => 'Lama', 'phone' => '081277770000']);

        $this->postJson('/api/customers', [
            'name' => 'Baru',
            'phone' => '081277770000',
        ])->assertStatus(422)->assertJsonValidationErrors('phone');
    }

    public function test_can_update_and_show_customer(): void
    {
        Sanctum::actingAs($this->makeUser('owner'), ['*']);

        $customer = $this->makeCustomer();

        $this->patchJson("/api/customers/{$customer->id}", [
            'name' => 'Nama Diubah',
            'notes' => 'Suka pedas',
        ])->assertOk()->assertJsonPath('data.name', 'Nama Diubah');

        $this->getJson("/api/customers/{$customer->id}")
            ->assertOk()
            ->assertJsonStructure(['data' => ['id', 'loyalty_points', 'loyalty_ledger', 'total_spend', 'visits']]);
    }

    public function test_earn_one_point_per_rupiah(): void
    {
        Sanctum::actingAs($this->makeUser('kasir', $this->branch), ['*']);

        $customer = $this->makeCustomer();
        $order = $this->makeOrder(42_500);

        $this->postJson('/api/loyalty/earn', [
            'customer_id' => $customer->id,
            'order_id' => $order->id,
        ])->assertOk()
            ->assertJsonPath('points', 42_500)
            ->assertJsonPath('balance_after', 42_500);

        $this->assertDatabaseHas('customers', [
            'id' => $customer->id,
            'loyalty_points' => 42_500,
        ]);
    }

    public function test_earn_is_idempotent_per_order(): void
    {
        Sanctum::actingAs($this->makeUser('kasir', $this->branch), ['*']);

        $customer = $this->makeCustomer();
        $order = $this->makeOrder(10_000);

        $this->postJson('/api/loyalty/earn', [
            'customer_id' => $customer->id,
            'order_id' => $order->id,
        ])->assertOk();

        $this->postJson('/api/loyalty/earn', [
            'customer_id' => $customer->id,
            'order_id' => $order->id,
        ])->assertOk()->assertJsonPath('balance_after', 10_000);

        $this->assertSame(10_000, $customer->fresh()->loyalty_points);
        $this->assertDatabaseCount('loyalty_ledger', 1);
    }

    public function test_redeem_reduces_balance(): void
    {
        Sanctum::actingAs($this->makeUser('kasir', $this->branch), ['*']);

        $customer = $this->makeCustomer(points: 5_000);
        $order = $this->makeOrder(20_000);

        $this->postJson('/api/loyalty/redeem', [
            'customer_id' => $customer->id,
            'order_id' => $order->id,
            'points' => 1_000,
        ])->assertOk()
            ->assertJsonPath('discount', 1_000)
            ->assertJsonPath('balance_after', 4_000);

        $this->assertSame(4_000, $customer->fresh()->loyalty_points);
        $this->assertDatabaseHas('loyalty_ledger', [
            'customer_id' => $customer->id,
            'type' => 'redeem',
            'points' => -1_000,
            'balance_after' => 4_000,
        ]);
    }

    public function test_redeem_fails_when_balance_insufficient(): void
    {
        Sanctum::actingAs($this->makeUser('kasir', $this->branch), ['*']);

        $customer = $this->makeCustomer(points: 500);
        $order = $this->makeOrder(20_000);

        $this->postJson('/api/loyalty/redeem', [
            'customer_id' => $customer->id,
            'order_id' => $order->id,
            'points' => 1_000,
        ])->assertStatus(422)->assertJsonValidationErrors('points');
    }

    public function test_redeem_below_minimum_fails(): void
    {
        Sanctum::actingAs($this->makeUser('kasir', $this->branch), ['*']);

        $customer = $this->makeCustomer(points: 5_000);
        $order = $this->makeOrder(20_000);

        $this->postJson('/api/loyalty/redeem', [
            'customer_id' => $customer->id,
            'order_id' => $order->id,
            'points' => 50,
        ])->assertStatus(422)->assertJsonValidationErrors('points');
    }

    public function test_settings_get_and_set(): void
    {
        Sanctum::actingAs($this->makeUser('owner'), ['*']);

        $this->putJson('/api/settings', [
            'loyalty.earn_per_rupiah' => 3,
        ])->assertOk()->assertJsonPath('loyalty.earn_per_rupiah', 3);

        $this->getJson('/api/settings')
            ->assertOk()
            ->assertJsonPath('loyalty.earn_per_rupiah', 3)
            ->assertJsonPath('loyalty.redeem_per_point', 1);
    }

    public function test_settings_branch_override(): void
    {
        Sanctum::actingAs($this->makeUser('owner'), ['*']);

        $this->putJson('/api/settings', ['loyalty.earn_per_rupiah' => 2])->assertOk();

        $this->putJson('/api/settings?branch_id='.$this->branch->id, [
            'loyalty.earn_per_rupiah' => 5,
        ])->assertOk();

        $this->getJson('/api/settings?branch_id='.$this->branch->id)
            ->assertOk()
            ->assertJsonPath('loyalty.earn_per_rupiah', 5);

        $this->getJson('/api/settings')
            ->assertOk()
            ->assertJsonPath('loyalty.earn_per_rupiah', 2);
    }

    public function test_otp_request_and_verify(): void
    {
        Sanctum::actingAs($this->makeUser('kasir', $this->branch), ['*']);

        $request = $this->postJson('/api/otp/request', [
            'purpose' => 'discount',
            'phone' => '081200001111',
        ])->assertOk()
            ->assertJsonStructure(['expires_at', 'provider', 'debug_code']);

        $code = $request->json('debug_code');
        $this->assertMatchesRegularExpression('/^\d{6}$/', $code);

        $this->postJson('/api/otp/verify', [
            'purpose' => 'discount',
            'code' => $code,
        ])->assertOk()->assertJsonPath('verified', true);

        // Sekali pakai: verifikasi ulang harus gagal.
        $this->postJson('/api/otp/verify', [
            'purpose' => 'discount',
            'code' => $code,
        ])->assertStatus(422)->assertJsonValidationErrors('code');
    }

    public function test_otp_expires_after_five_minutes(): void
    {
        Sanctum::actingAs($this->makeUser('kasir', $this->branch), ['*']);

        $code = $this->postJson('/api/otp/request', [
            'purpose' => 'refund',
            'phone' => '081200002222',
        ])->json('debug_code');

        $this->travel(6)->minutes();

        $this->postJson('/api/otp/verify', [
            'purpose' => 'refund',
            'code' => $code,
        ])->assertStatus(422)->assertJsonValidationErrors('code');
    }

    public function test_otp_locks_after_five_failed_attempts(): void
    {
        Sanctum::actingAs($this->makeUser('kasir', $this->branch), ['*']);

        $code = $this->postJson('/api/otp/request', [
            'purpose' => 'refund',
            'phone' => '081200003333',
        ])->json('debug_code');

        $wrong = $code === '000000' ? '111111' : '000000';

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/otp/verify', [
                'purpose' => 'refund',
                'code' => $wrong,
            ])->assertStatus(422);
        }

        // Kode benar pun ditolak setelah batas percobaan terlampaui.
        $this->postJson('/api/otp/verify', [
            'purpose' => 'refund',
            'code' => $code,
        ])->assertStatus(422)->assertJsonValidationErrors('code');
    }

    public function test_kasir_can_manage_customers_but_not_settings(): void
    {
        Sanctum::actingAs($this->makeUser('kasir', $this->branch), ['*']);

        $this->postJson('/api/customers', [
            'name' => 'Pelanggan Kasir',
            'phone' => '081255550000',
        ])->assertCreated();

        $this->putJson('/api/settings', [
            'loyalty.earn_per_rupiah' => 9,
        ])->assertStatus(403);
    }
}
