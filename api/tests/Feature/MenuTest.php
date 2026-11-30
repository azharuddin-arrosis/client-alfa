<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Models\DiningTable;
use App\Modules\Menu\Models\MenuCategory;
use App\Modules\Menu\Models\MenuItem;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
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

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->getJson('/api/menu/categories')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Nasi')
            ->assertJsonPath('data.0.items_count', 1);
    }

    public function test_owner_can_create_menu_item(): void
    {
        $category = MenuCategory::create(['name' => 'Kopi', 'sort_order' => 1]);
        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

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
        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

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

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->patchJson("/api/menu/items/{$item->id}/availability", ['is_available' => false])
            ->assertOk()
            ->assertJsonPath('data.is_available', false);
    }

    public function test_kasir_can_read_but_cannot_change_menu(): void
    {
        $category = MenuCategory::create(['name' => 'Minuman']);
        Sanctum::actingAs($this->userWithRole('kasir'), ['*']);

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

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->deleteJson("/api/menu/categories/{$category->id}")->assertStatus(422);
        $this->assertDatabaseHas('menu_categories', ['id' => $category->id]);
    }

    public function test_branch_manager_can_manage_tables_of_own_branch_only(): void
    {
        $own = Branch::factory()->create();
        $other = Branch::factory()->create();
        $manager = $this->userWithRole('branch_manager', $own);

        Sanctum::actingAs($manager, ['*']);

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

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->getJson("/api/branches/{$branch->id}/tables")
            ->assertOk()
            ->assertJsonCount(2, 'data');
    }

    public function test_promo_price_is_computed_for_active_period(): void
    {
        $category = MenuCategory::create(['name' => 'Nasi']);
        $item = MenuItem::create([
            'category_id' => $category->id,
            'name' => 'Nasi Goreng Promo',
            'price' => 50_000,
            'promo_type' => 'percent',
            'promo_value' => 20,
            'promo_label' => 'Promo Spesial',
            'promo_start' => now()->subDay()->toDateString(),
            'promo_end' => now()->addWeek()->toDateString(),
        ]);

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->getJson('/api/menu/items')
            ->assertOk()
            ->assertJsonPath('data.0.promo_price', 40_000)
            ->assertJsonPath('data.0.effective_price', 40_000)
            ->assertJsonPath('data.0.promo_label', 'Promo Spesial');
    }

    public function test_expired_promo_is_ignored(): void
    {
        $category = MenuCategory::create(['name' => 'Nasi']);
        MenuItem::create([
            'category_id' => $category->id,
            'name' => 'Nasi Goreng Lampau',
            'price' => 50_000,
            'promo_type' => 'nominal',
            'promo_value' => 10_000,
            'promo_start' => now()->subMonth()->toDateString(),
            'promo_end' => now()->subDay()->toDateString(),
        ]);

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->getJson('/api/menu/items')
            ->assertOk()
            ->assertJsonPath('data.0.promo_price', null)
            ->assertJsonPath('data.0.effective_price', 50_000);
    }

    public function test_nominal_promo_cannot_exceed_price(): void
    {
        $category = MenuCategory::create(['name' => 'Nasi']);
        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->postJson('/api/menu/items', [
            'category_id' => $category->id,
            'name' => 'Nasi Diskon Salah',
            'price' => 20_000,
            'promo_type' => 'nominal',
            'promo_value' => 20_000,
        ])->assertStatus(422)->assertJsonValidationErrors('promo_value');
    }

    public function test_menu_items_are_paginated_with_meta(): void
    {
        $category = MenuCategory::create(['name' => 'Minuman']);

        foreach (range(1, 7) as $number) {
            MenuItem::create([
                'category_id' => $category->id,
                'name' => 'Minuman '.$number,
                'price' => 10_000,
            ]);
        }

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->getJson('/api/menu/items?per_page=3&page=2')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('meta.current_page', 2)
            ->assertJsonPath('meta.last_page', 3)
            ->assertJsonPath('meta.total', 7);
    }

    public function test_multiple_images_can_be_uploaded_with_first_as_primary(): void
    {
        Storage::fake('public');

        $category = MenuCategory::create(['name' => 'Nasi']);
        $item = MenuItem::create([
            'category_id' => $category->id,
            'name' => 'Nasi Foto',
            'price' => 30_000,
        ]);

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->postJson("/api/menu/items/{$item->id}/images", [
            'images' => [
                UploadedFile::fake()->image('satu.jpg', 600, 400),
                UploadedFile::fake()->image('dua.jpg', 600, 400),
            ],
        ])
            ->assertCreated()
            ->assertJsonCount(2, 'data.images')
            ->assertJsonPath('data.images.0.is_primary', true)
            ->assertJsonPath('data.images.1.is_primary', false);

        $this->assertDatabaseCount('menu_item_images', 2);
    }

    public function test_primary_image_can_be_switched(): void
    {
        Storage::fake('public');

        $category = MenuCategory::create(['name' => 'Nasi']);
        $item = MenuItem::create([
            'category_id' => $category->id,
            'name' => 'Nasi Foto Dua',
            'price' => 30_000,
        ]);
        $first = $item->images()->create(['path' => 'menu-images/a.jpg', 'is_primary' => true]);
        $second = $item->images()->create(['path' => 'menu-images/b.jpg', 'is_primary' => false]);

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->patchJson("/api/menu/images/{$second->id}/primary")
            ->assertOk()
            ->assertJsonPath('data.image', '/storage/menu-images/b.jpg');

        $this->assertTrue($second->fresh()->is_primary);
        $this->assertFalse($first->fresh()->is_primary);
    }

    public function test_deleting_primary_image_promotes_next_image(): void
    {
        Storage::fake('public');

        $category = MenuCategory::create(['name' => 'Nasi']);
        $item = MenuItem::create([
            'category_id' => $category->id,
            'name' => 'Nasi Foto Tiga',
            'price' => 30_000,
        ]);
        $primary = $item->images()->create(['path' => 'menu-images/c.jpg', 'is_primary' => true]);
        $next = $item->images()->create(['path' => 'menu-images/d.jpg', 'is_primary' => false]);

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->deleteJson("/api/menu/images/{$primary->id}")->assertOk();

        $this->assertTrue($next->fresh()->is_primary);
        $this->assertDatabaseCount('menu_item_images', 1);
    }

    public function test_items_can_be_filtered_by_branch_availability(): void
    {
        $jakarta = Branch::factory()->create();
        $bandung = Branch::factory()->create();
        $category = MenuCategory::create(['name' => 'Nasi']);

        $both = MenuItem::create(['category_id' => $category->id, 'name' => 'Nasi Dua Cabang', 'price' => 30_000]);
        $onlyJakarta = MenuItem::create(['category_id' => $category->id, 'name' => 'Nasi Jakarta', 'price' => 30_000]);

        $both->branches()->sync([$jakarta->id, $bandung->id]);
        $onlyJakarta->branches()->sync([$jakarta->id]);

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->getJson("/api/menu/items?branch_id={$bandung->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Nasi Dua Cabang')
            ->assertJsonPath('data.0.branches.0.code', $jakarta->code);
    }

    public function test_items_can_be_filtered_by_promo(): void
    {
        $category = MenuCategory::create(['name' => 'Nasi']);
        MenuItem::create(['category_id' => $category->id, 'name' => 'Tanpa Promo', 'price' => 20_000]);
        MenuItem::create([
            'category_id' => $category->id,
            'name' => 'Dengan Promo',
            'price' => 20_000,
            'promo_type' => 'percent',
            'promo_value' => 10,
        ]);

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->getJson('/api/menu/items?promo=yes')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Dengan Promo');
    }

    public function test_delete_is_soft_and_item_can_be_restored(): void
    {
        $category = MenuCategory::create(['name' => 'Nasi']);
        $item = MenuItem::create([
            'category_id' => $category->id,
            'name' => 'Nasi Recycle',
            'price' => 25_000,
        ]);

        Sanctum::actingAs($this->userWithRole('owner'), ['*']);

        $this->deleteJson("/api/menu/items/{$item->id}")->assertNoContent();
        $this->assertSoftDeleted('menu_items', ['id' => $item->id]);

        // default list tidak menampilkan item terhapus
        $this->getJson('/api/menu/items')->assertOk()->assertJsonCount(0, 'data');

        // recycle bin
        $this->getJson('/api/menu/items?trashed=only')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Nasi Recycle');

        $this->patchJson("/api/menu/items/{$item->id}/restore")
            ->assertOk()
            ->assertJsonPath('data.name', 'Nasi Recycle');

        $this->assertNotSoftDeleted('menu_items', ['id' => $item->id]);
    }
}
