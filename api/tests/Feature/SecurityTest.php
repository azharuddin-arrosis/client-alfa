<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SecurityTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolePermissionSeeder::class);

        $branch = Branch::factory()->create();
        $this->owner = User::factory()->create(['branch_id' => $branch->id, 'is_active' => true]);
        $this->owner->assignRole('owner');
    }

    public function test_overview_lists_active_sessions(): void
    {
        Sanctum::actingAs($this->owner, ['*']);

        $this->owner->createToken('Tablet Kasir', ['admin']);
        $this->owner->createToken('Desktop Admin', ['admin']);

        $response = $this->getJson('/api/security/overview')->assertOk();

        $response->assertJsonStructure([
            'data' => [
                'stats' => ['active_sessions', 'users_logged_in', 'failed_logins_7d', 'security_events_7d'],
                'sessions' => [['id', 'device', 'is_current', 'user' => ['id', 'name', 'email']]],
                'events',
            ],
        ]);

        $this->assertSame(2, $response->json('data.stats.active_sessions'));
    }

    public function test_revoking_a_session_deletes_the_token(): void
    {
        Sanctum::actingAs($this->owner, ['*']);

        $token = $this->owner->createToken('Perangkat Hilang', ['admin'])->accessToken;

        $this->deleteJson("/api/security/sessions/{$token->id}")->assertOk();

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $token->id]);
    }

    public function test_revoke_others_keeps_current_session(): void
    {
        // Tanpa actingAs: autentikasi murni lewat Bearer token agar token "saat ini" terdeteksi.
        $current = $this->owner->createToken('Sesi Ini', ['admin']);

        // Token lain milik user yang sama.
        $this->owner->createToken('Perangkat Lain', ['admin']);

        $this->withHeader('Authorization', 'Bearer '.$current->plainTextToken)
            ->postJson('/api/security/sessions/revoke', ['scope' => 'others'])
            ->assertOk()
            ->assertJsonPath('deleted', 1);

        $this->assertDatabaseHas('personal_access_tokens', ['id' => $current->accessToken->id]);
    }

    public function test_kasir_cannot_access_security_endpoints(): void
    {
        $branch = Branch::factory()->create();
        $kasir = User::factory()->create(['branch_id' => $branch->id, 'is_active' => true]);
        $kasir->assignRole('kasir');
        Sanctum::actingAs($kasir, ['*']);

        $this->getJson('/api/security/overview')->assertForbidden();
    }
}
