<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Menu\Models\MenuCategory;
use App\Modules\Menu\Models\MenuItem;
use App\Modules\Pos\Models\Order;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class PublicOrderTest extends TestCase
{
    use RefreshDatabase;

    private Branch $branch;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolePermissionSeeder::class);

        // Route file belum didaftarkan di bootstrap/app.php → daftarkan lokal untuk test.
        Route::middleware('api')->prefix('api')->group(base_path('routes/public.php'));

        $this->branch = Branch::factory()->create();

        $this->owner = User::factory()->create([
            'branch_id' => $this->branch->id,
            'is_active' => true,
        ]);
        $this->owner->assignRole('owner');
    }

    private function menuItem(bool $available = true, int $price = 50_000, bool $attach = true): MenuItem
    {
        $category = MenuCategory::firstOrCreate(['name' => 'Nasi']);

        $item = MenuItem::create([
            'category_id' => $category->id,
            'name' => 'Menu '.fake()->unique()->numberBetween(1, 99999),
            'price' => $price,
            'is_available' => $available,
        ]);

        if ($attach) {
            $item->branches()->attach($this->branch->id, ['is_available' => true]);
        }

        return $item;
    }

    public function test_public_menu_only_lists_available_items_at_branch(): void
    {
        $available = $this->menuItem();
        $soldOut = $this->menuItem(false);
        $otherBranchOnly = $this->menuItem(true, 30_000, false);

        $response = $this->getJson('/api/public/menu?branch_id='.$this->branch->id)->assertOk();

        $names = collect($response->json('data'))
            ->flatMap(fn (array $category) => $category['items'])
            ->pluck('name');

        $this->assertTrue($names->contains($available->name));
        $this->assertFalse($names->contains($soldOut->name));
        $this->assertFalse($names->contains($otherBranchOnly->name));
    }

    public function test_public_order_creates_qr_order_and_token_can_be_viewed(): void
    {
        $item = $this->menuItem(true, 50_000);

        $response = $this->postJson('/api/public/orders', [
            'branch_id' => $this->branch->id,
            'channel' => 'qr',
            'name' => 'Budi',
            'phone' => '08123456789',
            'items' => [
                ['menu_item_id' => $item->id, 'qty' => 2, 'note' => 'tanpa sambal'],
            ],
        ])->assertCreated();

        $token = $response->json('data.token');

        $response
            ->assertJsonPath('data.channel', 'qr')
            ->assertJsonPath('data.status', 'open')
            ->assertJsonPath('data.customer_name', 'Budi')
            ->assertJsonPath('data.subtotal', 100_000)
            // service 5% = 5.000 ; PB1 10% dari 105.000 = 10.500
            ->assertJsonPath('data.service_total', 5_000)
            ->assertJsonPath('data.tax_total', 10_500)
            ->assertJsonPath('data.grand_total', 115_500);

        $this->assertIsString($token);
        $this->assertSame(32, strlen($token));

        $order = Order::query()->where('source_token', $token)->firstOrFail();
        $this->assertSame($this->owner->id, $order->user_id);
        $this->assertSame('qr', $order->channel);
        $this->assertSame('08123456789', $order->customer_phone);

        $event = DB::table('order_events')->where('order_id', $order->id)->first();
        $this->assertNotNull($event);
        $payload = json_decode($event->payload, true);
        $this->assertTrue($payload['created_by_system']);
        $this->assertSame('qr', $payload['channel']);

        $this->getJson('/api/public/orders/'.$token)
            ->assertOk()
            ->assertJsonPath('data.id', $order->id)
            ->assertJsonPath('data.status', 'open')
            ->assertJsonCount(1, 'data.items');
    }

    public function test_public_order_rejects_unavailable_item(): void
    {
        $soldOut = $this->menuItem(false);

        $this->postJson('/api/public/orders', [
            'branch_id' => $this->branch->id,
            'channel' => 'online',
            'name' => 'Rina',
            'phone' => '08123456780',
            'items' => [
                ['menu_item_id' => $soldOut->id, 'qty' => 1],
            ],
        ])->assertStatus(422);
    }
}
