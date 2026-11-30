<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Reservation\Models\Reservation;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ReservationDepositTest extends TestCase
{
    use RefreshDatabase;

    private Branch $branch;

    private Reservation $reservation;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolePermissionSeeder::class);

        $this->branch = Branch::factory()->create();
        $manager = User::factory()->create(['branch_id' => $this->branch->id, 'is_active' => true]);
        $manager->assignRole('branch_manager');
        Sanctum::actingAs($manager, ['*']);

        $this->reservation = Reservation::create([
            'branch_id' => $this->branch->id,
            'customer_name' => 'Tamu Deposit',
            'phone' => '081299990001',
            'pax' => 2,
            'slot_start' => now()->addDay()->setTime(19, 0),
            'slot_end' => now()->addDay()->setTime(20, 30),
            'status' => 'pending',
            'deposit_required' => 100_000,
            'deposit_paid' => 0,
        ]);
    }

    public function test_partial_deposit_is_recorded_and_keeps_status_pending(): void
    {
        $this->postJson("/api/reservations/{$this->reservation->id}/deposit", [
            'amount' => 40_000,
            'method' => 'qris',
            'reference' => 'QR-123',
        ])
            ->assertOk()
            ->assertJsonPath('data.deposit_paid', 40_000)
            ->assertJsonPath('data.deposit_method', 'qris')
            ->assertJsonPath('data.status', 'pending');
    }

    public function test_full_deposit_confirms_the_reservation(): void
    {
        $this->postJson("/api/reservations/{$this->reservation->id}/deposit", [
            'amount' => 100_000,
            'method' => 'transfer',
        ])
            ->assertOk()
            ->assertJsonPath('data.deposit_paid', 100_000)
            ->assertJsonPath('data.status', 'confirmed');
    }

    public function test_deposit_cannot_exceed_requirement(): void
    {
        $this->postJson("/api/reservations/{$this->reservation->id}/deposit", [
            'amount' => 150_000,
            'method' => 'tunai',
        ])->assertStatus(422);
    }

    public function test_refund_clears_deposit_and_cancels_reservation(): void
    {
        $this->postJson("/api/reservations/{$this->reservation->id}/deposit", [
            'amount' => 100_000,
            'method' => 'tunai',
        ])->assertOk();

        $this->postJson("/api/reservations/{$this->reservation->id}/refund", [
            'reason' => 'Tamu batal',
        ])
            ->assertOk()
            ->assertJsonPath('data.deposit_paid', 0)
            ->assertJsonPath('data.status', 'cancelled');

        $this->assertNotNull($this->reservation->fresh()->deposit_refunded_at);
    }
}
