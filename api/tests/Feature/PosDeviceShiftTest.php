<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Pos\Models\PosDevice;
use App\Modules\Pos\Models\Shift;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PosDeviceShiftTest extends TestCase
{
    use RefreshDatabase;

    private Branch $branch;

    private PosDevice $device;

    private string $deviceToken = 'device-token-uji-123';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);

        $this->branch = Branch::factory()->create();

        $this->device = PosDevice::create([
            'branch_id' => $this->branch->id,
            'name' => 'Tablet Kasir 1',
            'code' => 'AKTIF-UJI',
            'is_active' => true,
        ]);
    }

    private function cashier(string $code, string $pin, string $role = 'kasir'): User
    {
        $user = User::factory()->create([
            'branch_id' => $this->branch->id,
            'is_active' => true,
            'employee_code' => $code,
            'pin_hash' => bcrypt($pin),
        ]);
        $user->assignRole($role);
        $user->branches()->attach($this->branch->id, ['is_default' => true]);

        return $user->fresh();
    }

    private function activate(): string
    {
        $response = $this->postJson('/api/pos/devices/activate', ['code' => 'AKTIF-UJI'])
            ->assertOk();

        return $response->json('data.token');
    }

    public function test_activation_returns_device_token_and_branch(): void
    {
        $response = $this->postJson('/api/pos/devices/activate', ['code' => 'AKTIF-UJI'])
            ->assertOk()
            ->assertJsonPath('data.device.branch_id', $this->branch->id);

        $this->assertNotEmpty($response->json('data.token'));
        $this->assertNotNull($this->device->fresh()->token_hash);
    }

    public function test_unknown_activation_code_is_rejected(): void
    {
        $this->postJson('/api/pos/devices/activate', ['code' => 'SALAH'])
            ->assertStatus(422);
    }

    public function test_shift_users_requires_device_token(): void
    {
        $this->getJson('/api/pos/shift-users')->assertStatus(401);

        $token = $this->activate();
        $this->cashier('KSR-900', '1234');

        $this->getJson('/api/pos/shift-users', ['X-Pos-Device' => $token])
            ->assertOk()
            ->assertJsonPath('meta.branch_id', $this->branch->id)
            ->assertJsonCount(1, 'data');
    }

    public function test_open_shift_with_nip_and_pin(): void
    {
        $token = $this->activate();
        $cashier = $this->cashier('KSR-901', '1234');

        $response = $this->withHeaders(['X-Pos-Device' => $token])
            ->postJson('/api/pos/shifts/open', [
                'employee_code' => 'KSR-901',
                'pin' => '1234',
                'opening_float' => 300_000,
            ])
            ->assertCreated()
            ->assertJsonPath('user.name', $cashier->name)
            ->assertJsonPath('data.branch_id', $this->branch->id);

        $this->assertNotEmpty($response->json('token'));
        $this->assertDatabaseHas('shifts', [
            'user_id' => $cashier->id,
            'branch_id' => $this->branch->id,
            'status' => 'open',
            'opening_float' => 300_000,
        ]);
    }

    public function test_wrong_pin_is_rejected(): void
    {
        $token = $this->activate();
        $this->cashier('KSR-902', '1234');

        $this->withHeaders(['X-Pos-Device' => $token])
            ->postJson('/api/pos/shifts/open', [
                'employee_code' => 'KSR-902',
                'pin' => '9999',
                'opening_float' => 100_000,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('pin');
    }

    public function test_cashier_outside_branch_cannot_open_shift(): void
    {
        $token = $this->activate();
        $other = Branch::factory()->create();
        $user = User::factory()->create([
            'branch_id' => $other->id,
            'is_active' => true,
            'employee_code' => 'KSR-903',
            'pin_hash' => bcrypt('1234'),
        ]);
        $user->assignRole('kasir');

        $this->withHeaders(['X-Pos-Device' => $token])
            ->postJson('/api/pos/shifts/open', [
                'employee_code' => 'KSR-903',
                'pin' => '1234',
                'opening_float' => 100_000,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('employee_code');
    }

    public function test_handover_closes_shift_and_opens_for_next_cashier(): void
    {
        $token = $this->activate();
        $first = $this->cashier('KSR-904', '1234');
        $second = $this->cashier('KSR-905', '5678');

        $open = $this->withHeaders(['X-Pos-Device' => $token])
            ->postJson('/api/pos/shifts/open', [
                'employee_code' => 'KSR-904',
                'pin' => '1234',
                'opening_float' => 200_000,
            ])->json('data');

        $this->withHeaders(['X-Pos-Device' => $token])
            ->postJson("/api/pos/shifts/{$open['id']}/handover", [
                'counted_cash' => 200_000,
                'employee_code' => 'KSR-905',
                'pin' => '5678',
                'opening_float' => 100_000,
            ])
            ->assertCreated()
            ->assertJsonPath('user.id', $second->id)
            ->assertJsonPath('data.previous_shift.difference', 0);

        $this->assertDatabaseHas('shifts', ['id' => $open['id'], 'status' => 'closed']);
        $this->assertDatabaseHas('shifts', ['user_id' => $second->id, 'status' => 'open']);
    }
}
