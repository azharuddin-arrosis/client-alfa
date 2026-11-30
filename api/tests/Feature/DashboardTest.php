<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    private Branch $branch;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolePermissionSeeder::class);

        $this->branch = Branch::factory()->create(['name' => 'Cabang Uji', 'is_active' => true]);

        $this->owner = User::factory()->create(['branch_id' => null, 'is_active' => true]);
        $this->owner->assignRole('owner');
        Sanctum::actingAs($this->owner->fresh(), ['*']);
    }

    private function paidOrder(int $amount, Carbon $paidAt): int
    {
        return DB::table('orders')->insertGetId([
            'code' => 'TST-'.uniqid(),
            'branch_id' => $this->branch->id,
            'user_id' => $this->owner->id,
            'type' => 'dine_in',
            'guest_count' => 1,
            'status' => 'paid',
            'subtotal' => $amount,
            'discount_total' => 0,
            'service_total' => 0,
            'tax_total' => 0,
            'rounding_total' => 0,
            'grand_total' => $amount,
            'paid_at' => $paidAt,
            'channel' => 'pos',
            'created_at' => $paidAt,
            'updated_at' => $paidAt,
        ]);
    }

    public function test_dashboard_returns_real_kpis_from_orders(): void
    {
        $this->paidOrder(150_000, now()->subHour());
        $this->paidOrder(50_000, now()->subHours(2));
        $this->paidOrder(90_000, now()->subDay());

        $response = $this->getJson('/api/reports/dashboard')->assertOk();

        $response
            ->assertJsonPath('data.kpis.revenue_today', 200_000)
            ->assertJsonPath('data.kpis.orders_today', 2)
            ->assertJsonPath('data.kpis.active_branches', 1)
            ->assertJsonPath('data.branches.0.name', 'Cabang Uji')
            ->assertJsonStructure([
                'data' => [
                    'kpis' => ['revenue_today', 'orders_today', 'revenue_mtd', 'aov_today', 'growth_pct'],
                    'branches',
                    'alerts',
                ],
            ]);

        $this->assertGreaterThanOrEqual(200_000, $response->json('data.kpis.revenue_mtd'));
    }

    public function test_dashboard_requires_report_permission(): void
    {
        $kasir = User::factory()->create(['branch_id' => $this->branch->id, 'is_active' => true]);
        $kasir->assignRole('kasir');
        Sanctum::actingAs($kasir->fresh(), ['*']);

        $this->getJson('/api/reports/dashboard')->assertForbidden();
    }

    public function test_dashboard_is_forbidden_for_guests(): void
    {
        $this->app['auth']->forgetGuards();

        $this->getJson('/api/reports/dashboard')->assertUnauthorized();
    }
}
