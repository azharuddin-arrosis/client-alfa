<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AuthRbacTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolePermissionSeeder::class);
    }

    private function makeUser(string $role, ?Branch $branch = null, array $attributes = []): User
    {
        $user = User::factory()->create(array_merge([
            'branch_id' => $branch?->id,
            'is_active' => true,
        ], $attributes));

        $user->assignRole($role);

        return $user->fresh();
    }

    public function test_login_returns_token_and_user_payload(): void
    {
        $user = $this->makeUser('owner', null, [
            'email' => 'owner@test.local',
            'password' => Hash::make('password'),
        ]);

        $response = $this->postJson('/api/auth/login', [
            'email' => 'owner@test.local',
            'password' => 'password',
        ]);

        $response->assertOk()
            ->assertJsonPath('user.email', $user->email)
            ->assertJsonPath('user.roles.0', 'owner')
            ->assertJsonStructure(['token', 'user' => ['id', 'name', 'permissions']]);
    }

    public function test_login_rejects_wrong_password(): void
    {
        $this->makeUser('kasir', null, [
            'email' => 'kasir@test.local',
            'password' => Hash::make('password'),
        ]);

        $this->postJson('/api/auth/login', [
            'email' => 'kasir@test.local',
            'password' => 'salah',
        ])->assertStatus(422)->assertJsonValidationErrors('email');
    }

    public function test_login_rejects_inactive_user(): void
    {
        $this->makeUser('kasir', null, [
            'email' => 'nonaktif@test.local',
            'password' => Hash::make('password'),
            'is_active' => false,
        ]);

        $this->postJson('/api/auth/login', [
            'email' => 'nonaktif@test.local',
            'password' => 'password',
        ])->assertStatus(403);
    }

    public function test_me_requires_authentication(): void
    {
        $this->getJson('/api/auth/me')->assertUnauthorized();
    }

    public function test_me_returns_authenticated_user(): void
    {
        $branch = Branch::factory()->create();
        $user = $this->makeUser('kasir', $branch);

        Sanctum::actingAs($user, ['*']);

        $this->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.branch.id', $branch->id);
    }

    public function test_logout_revokes_current_token(): void
    {
        $user = $this->makeUser('owner', null, [
            'email' => 'owner2@test.local',
            'password' => Hash::make('password'),
        ]);

        $token = $user->createToken('test')->plainTextToken;

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/auth/logout')
            ->assertNoContent();

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_pin_verify_accepts_correct_pin(): void
    {
        $user = $this->makeUser('branch_manager', null);
        $user->forceFill(['pin_hash' => Hash::make('1234')])->save();

        Sanctum::actingAs($user->fresh(), ['*']);

        $this->postJson('/api/auth/pin/verify', ['pin' => '1234'])
            ->assertOk()
            ->assertJsonPath('ok', true);
    }

    public function test_pin_verify_rejects_wrong_pin(): void
    {
        $user = $this->makeUser('branch_manager', null);
        $user->forceFill(['pin_hash' => Hash::make('1234')])->save();

        Sanctum::actingAs($user->fresh(), ['*']);

        $this->postJson('/api/auth/pin/verify', ['pin' => '9999'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('pin');
    }

    public function test_kasir_cannot_list_branches(): void
    {
        $kasir = $this->makeUser('kasir', Branch::factory()->create());

        Sanctum::actingAs($kasir, ['*']);

        $this->getJson('/api/branches')->assertForbidden();
    }

    public function test_owner_can_list_all_branches(): void
    {
        Branch::factory()->count(3)->create();
        $owner = $this->makeUser('owner');

        Sanctum::actingAs($owner, ['*']);

        $this->getJson('/api/branches')->assertOk()->assertJsonCount(3, 'data');
    }

    public function test_branch_manager_only_sees_users_of_own_branch(): void
    {
        $own = Branch::factory()->create();
        $other = Branch::factory()->create();

        $manager = $this->makeUser('branch_manager', $own);
        $this->makeUser('kasir', $own, ['email' => 'kasir.own@test.local']);
        $this->makeUser('kasir', $other, ['email' => 'kasir.other@test.local']);

        Sanctum::actingAs($manager, ['*']);

        $response = $this->getJson('/api/users')->assertOk();

        $emails = collect($response->json('data'))->pluck('email');

        $this->assertTrue($emails->contains('kasir.own@test.local'));
        $this->assertFalse($emails->contains('kasir.other@test.local'));
    }
}
