<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Attendance\Models\AttendanceQrToken;
use App\Modules\Branch\Models\Branch;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ReservationAttendanceTest extends TestCase
{
    use RefreshDatabase;

    private Branch $branch;

    private User $manager;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolePermissionSeeder::class);

        // Route file belum didaftarkan di bootstrap/app.php → daftarkan lokal untuk test.
        Route::middleware('api')->prefix('api')->group(base_path('routes/reservation.php'));
        Route::middleware('api')->prefix('api')->group(base_path('routes/attendance.php'));

        $this->branch = Branch::factory()->create();

        $this->manager = User::factory()->create([
            'branch_id' => $this->branch->id,
            'is_active' => true,
        ]);
        $this->manager->assignRole('branch_manager');
        $this->manager->setPin('2468');
        $this->manager->save();

        Sanctum::actingAs($this->manager->fresh(), ['*']);
    }

    public function test_reservation_deposit_is_twenty_percent_of_estimate(): void
    {
        $response = $this->postJson('/api/reservations', [
            'branch_id' => $this->branch->id,
            'customer_name' => 'Budi',
            'phone' => '081200000001',
            'pax' => 2,
            'slot_start' => now()->addDay()->setTime(19, 0)->toDateTimeString(),
        ])->assertCreated();

        // 2 pax × Rp 100.000 × 20% = Rp 40.000
        $response
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.deposit_required', 40_000)
            ->assertJsonPath('data.deposit_paid', 0);

        $start = strtotime($response->json('data.slot_start'));
        $end = strtotime($response->json('data.slot_end'));

        $this->assertSame(90, (int) round(($end - $start) / 60));
    }

    public function test_reservation_slot_capacity_is_enforced(): void
    {
        $slot = now()->addDay()->setTime(20, 0)->toDateTimeString();

        $this->postJson('/api/reservations', [
            'branch_id' => $this->branch->id,
            'customer_name' => 'Rombongan A',
            'phone' => '081200000002',
            'pax' => 30,
            'slot_start' => $slot,
        ])->assertCreated();

        $this->postJson('/api/reservations', [
            'branch_id' => $this->branch->id,
            'customer_name' => 'Rombongan B',
            'phone' => '081200000003',
            'pax' => 20,
            'slot_start' => $slot,
        ])->assertStatus(422);
    }

    public function test_confirm_changes_status_to_confirmed(): void
    {
        $reservation = $this->postJson('/api/reservations', [
            'branch_id' => $this->branch->id,
            'customer_name' => 'Siti',
            'phone' => '081200000004',
            'pax' => 4,
            'slot_start' => now()->addDay()->setTime(18, 30)->toDateTimeString(),
        ])->json('data');

        $this->postJson("/api/reservations/{$reservation['id']}/confirm", [
            'deposit_paid' => $reservation['deposit_required'],
        ])
            ->assertOk()
            ->assertJsonPath('data.status', 'confirmed')
            ->assertJsonPath('data.deposit_paid', 80_000);
    }

    public function test_waiting_list_notify_sends_wa_and_marks_notified(): void
    {
        Log::spy();

        $entry = $this->postJson('/api/waiting-list', [
            'branch_id' => $this->branch->id,
            'name' => 'Andi',
            'phone' => '081200000005',
            'pax' => 3,
        ])->assertCreated()->json('data');

        $this->postJson("/api/waiting-list/{$entry['id']}/notify")
            ->assertOk()
            ->assertJsonPath('data.status', 'notified')
            ->assertJsonPath('notification.provider', 'log')
            ->assertJsonPath('notification.status', 'sent');

        $this->assertNotNull(
            \App\Modules\Reservation\Models\WaitingList::find($entry['id'])->notified_at,
        );

        Log::shouldHaveReceived('info')->once();
    }

    public function test_attendance_pin_valid_then_out(): void
    {
        $this->postJson('/api/attendance/clock', [
            'method' => 'pin',
            'pin' => '2468',
        ])
            ->assertCreated()
            ->assertJsonPath('data.type', 'in')
            ->assertJsonPath('data.method', 'pin');

        $this->postJson('/api/attendance/clock', [
            'method' => 'pin',
            'pin' => '2468',
        ])
            ->assertCreated()
            ->assertJsonPath('data.type', 'out');
    }

    public function test_attendance_pin_invalid_is_rejected(): void
    {
        $this->postJson('/api/attendance/clock', [
            'method' => 'pin',
            'pin' => '9999',
        ])->assertStatus(422);
    }

    public function test_attendance_qr_valid_and_expired_token(): void
    {
        $tokenResponse = $this->postJson('/api/attendance/qr-token', [
            'branch_id' => $this->branch->id,
        ])->assertCreated();

        $token = $tokenResponse->json('data.token');

        $this->postJson('/api/attendance/clock', [
            'method' => 'qr',
            'qr_token' => $token,
        ])
            ->assertCreated()
            ->assertJsonPath('data.method', 'qr');

        AttendanceQrToken::create([
            'branch_id' => $this->branch->id,
            'token' => 'expired-token',
            'expires_at' => now()->subMinute(),
            'created_by' => $this->manager->id,
        ]);

        $this->postJson('/api/attendance/clock', [
            'method' => 'qr',
            'qr_token' => 'expired-token',
        ])->assertStatus(422);
    }

    public function test_attendance_gps_records_coordinates_and_rejects_far_location(): void
    {
        $this->postJson('/api/attendance/clock', [
            'method' => 'gps',
            'lat' => -6.2000000,
            'lng' => 106.8166660,
            'accuracy' => 8,
        ])->assertCreated();

        $this->branch->forceFill(['lat' => -6.2000000, 'lng' => 106.8166660])->save();

        $this->postJson('/api/attendance/clock', [
            'method' => 'gps',
            'lat' => -6.3500000,
            'lng' => 106.8166660,
        ])->assertStatus(422);

        $this->postJson('/api/attendance/clock', [
            'method' => 'gps',
            'lat' => -6.2003000,
            'lng' => 106.8166660,
            'accuracy' => 5,
        ])->assertCreated();
    }
}
