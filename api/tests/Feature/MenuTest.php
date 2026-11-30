<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Models\DiningTable;
use App\Modules\Menu\Models\MenuCategory;
use App\Modules\Menu\Models\MenuItem;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MenuTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
    }

    private function userWithRole(string $role, ?Branch $branch = null): User
    {
        $user = User::factory()->create(['branch_id' => $branch?->id, 'is_active' => true]);
        $user->assignRole($role);

        return $user->fresh();
    }

    public function test_owner_can_list_categories_with_item_counts(): void
    {
        $category = MenuCategory::create(['name' => 'Nasi', 'sort_order' => 1]);
        MenuItem::create([
            'category_id' => $category->id,
            'name' => 'Nasi Goreng',
            'price' => 42_000,
        ]);

        Sanctum::actingAs($this->userWithRole('owner'));

        $this->getJson('/api/menu/categories')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Nasi')
            ->assertJsonPath('data.0.items_count', 1);
    }

    public function test_owner_can_create_menu_item(): void
    {
        $category = MenuCategory::create(['name' => 'Kopi', 'sort_order' => 1]);
        Sanctum::actingAs($this->userWithRole('owner'));

        $this->postJson('/api/menu/items', [
            'category_id' => $category->id,
            'name' => 'Kopi Susu',
            'price' => 26_000,
            'image' => '/products/kopi-susu.jpg',
            'is_bestseller' => true,
        ])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Kopi Susu')
            ->assertJsonPath('data.price', 26_000);

        $this->assertDatabaseHas('menu_items', ['name' => 'Kopi Susu', 'price' => 26_000]);
    }

    public function test_item_price_must_be_integer_rupiah(): void
    {
        $category = MenuCategory::create(['name' => 'Kopi']);
        Sanctum::actingAs($this->userWithRole('owner'));

        $this->postJson('/api/menu/items', [
            'category_id' => $category->id,
            'name' => 'Kopi Susu',
            'price' => '26.500',
        ])->assertStatus(422)->assertJsonValidationErrors('price');
    }

    public function test_owner_can_toggle_availability(): void
    {
        $category = MenuCategory::create(['name' => 'Ayam']);
        $item = MenuItem::create([
            'category_id' => $category->id,
            'name' => 'Ayam Geprek',
            'price' => 35_000,
        ]);

        Sanctum::actingAs($this->userWithRole('owner'));

        $this->patchJson("/api/menu/items/{$item->id}/availability", ['is_available' => false])
            ->assertOk()
            ->assertJsonPath('data.is_available', false);
    }

    public function test_kasir_can_read_but_cannot_change_menu(): void
    {
        $category = MenuCategory::create(['name' => 'Minuman']);
        Sanctum::actingAs($this->userWithRole('kasir'));

        $this->getJson('/api/menu/items')->assertOk();

        $this->postJson('/api/menu/items', [
            'category_id' => $category->id,
            'name' => 'Es Teh',
            'price' => 10_000,
        ])->assertForbidden();
    }

    public function test_category_with_items_cannot_be_deleted(): void
    {
        $category = MenuCategory::create(['name' => 'Sate']);
        MenuItem::create(['category_id' => $category->id, 'name' => 'Sate Ayam', 'price' => 42_000]);

        Sanctum::actingAs($this->userWithRole('owner'));

        $this->deleteJson("/api/menu/categories/{$category->id}")->assertStatus(422);
        $this->assertDatabaseHas('menu_categories', ['id' => $category->id]);
    }

    public function test_branch_manager_can_manage_tables_of_own_branch_only(): void
    {
        $own = Branch::factory()->create();
        $other = Branch::factory()->create();
        $manager = $this->userWithRole('branch_manager', $own);

        Sanctum::actingAs($manager);

        $this->postJson("/api/branches/{$own->id}/tables", ['code' => 'A-01', 'capacity' => 4])
            ->assertCreated();

        // Cabang lain tersaring global scope BranchScoped → 404 (tidak terekspos), atau 403 dari policy.
        $response = $this->postJson("/api/branches/{$other->id}/tables", ['code' => 'B-01', 'capacity' => 4]);
        $this->assertContains($response->status(), [403, 404]);
    }

    public function test_tables_list_is_scoped_to_branch(): void
    {
        $branch = Branch::factory()->create();
        DiningTable::create(['branch_id' => $branch->id, 'code' => 'A-01', 'capacity' => 4]);
        DiningTable::create(['branch_id' => $branch->id, 'code' => 'A-02', 'capacity' => 6, 'area' => 'outdoor']);

        Sanctum::actingAs($this->userWithRole('owner'));

        $this->getJson("/api/branches/{$branch->id}/tables")
            ->assertOk()
            ->assertJsonCount(2, 'data');
    }
}
