<?php

namespace Database\Seeders;

use App\Modules\Branch\Models\Branch;
use App\Modules\Inventory\Models\InventoryCategory;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Menu\Models\MenuCategory;
use App\Modules\Menu\Models\MenuItem;
use App\Modules\Pos\Models\PosDevice;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Data dummy massal untuk demo & uji tampilan.
 * Semua baris buatan seeder ini ditandai kode berawalan BULK- agar bisa
 * dihapus dan dibuat ulang tanpa menyentuh data demo asli.
 */
class BulkDemoSeeder extends Seeder
{
    private int $branchId = 0;

    private int $branch2Id = 0;

    /** @var list<int> */
    private array $warehouseIds = [];

    /** @var list<int> */
    private array $itemIds = [];

    /** @var list<int> */
    private array $menuIds = [];

    /** @var list<int> */
    private array $userId = [];

    /** @var list<int> */
    private array $shiftIds = [];

    public function run(): void
    {
        $branch = Branch::withoutGlobalScopes()->where('code', 'CBG-01')->first()
            ?? Branch::withoutGlobalScopes()->first();

        if (! $branch) {
            $this->command?->warn('Tidak ada cabang. Jalankan DemoDataSeeder dulu.');

            return;
        }

        $this->branchId = $branch->id;
        $this->branch2Id = Branch::withoutGlobalScopes()
            ->where('id', '!=', $branch->id)
            ->value('id') ?? $branch->id;

        $this->warehouseIds = Warehouse::withoutGlobalScopes()
            ->where('branch_id', $this->branchId)
            ->pluck('id')
            ->all();

        $this->userId = User::withoutGlobalScopes()->pluck('id')->all();
        $this->shiftIds = DB::table('shifts')->where('branch_id', $this->branchId)->pluck('id')->all();

        $this->reset();
        $this->inventoryItems();
        $this->menuItems();
        $this->customers();
        $this->vouchers();
        $this->orders();
        $this->occupyTables();
        $this->suppliers();
        $this->purchaseOrders();
        $this->goodsReceipts();
        $this->opnames();
        $this->transfers();
        $this->staffMeals();
        $this->attendances();
        $this->reservations();
        $this->waitingList();
        $this->cashMovements();
        $this->systemEvents();

        $this->report();
    }

    /** Hapus hanya data buatan seeder ini. */
    private function reset(): void
    {
        $orderIds = DB::table('orders')->where('code', 'like', 'BULK-%')->pluck('id');
        DB::table('order_items')->whereIn('order_id', $orderIds)->delete();
        DB::table('payments')->whereIn('order_id', $orderIds)->delete();
        DB::table('orders')->whereIn('id', $orderIds)->delete();

        $poIds = DB::table('purchase_orders')->where('code', 'like', 'BULK-%')->pluck('id');
        DB::table('purchase_order_items')->whereIn('purchase_order_id', $poIds)->delete();
        DB::table('purchase_orders')->whereIn('id', $poIds)->delete();

        $grnIds = DB::table('goods_receipts')->where('code', 'like', 'BULK-%')->pluck('id');
        DB::table('goods_receipt_items')->whereIn('goods_receipt_id', $grnIds)->delete();
        DB::table('goods_receipts')->whereIn('id', $grnIds)->delete();

        $opnameIds = DB::table('stock_opnames')->where('code', 'like', 'BULK-%')->pluck('id');
        DB::table('stock_opname_items')->whereIn('opname_id', $opnameIds)->delete();
        DB::table('stock_opnames')->whereIn('id', $opnameIds)->delete();

        $transferIds = DB::table('stock_transfers')->where('code', 'like', 'BULK-%')->pluck('id');
        DB::table('stock_transfer_items')->whereIn('transfer_id', $transferIds)->delete();
        DB::table('stock_transfers')->whereIn('id', $transferIds)->delete();

        DB::table('suppliers')->where('code', 'like', 'BULK-%')->delete();
        DB::table('vouchers')->where('code', 'like', 'BULK-%')->delete();
        DB::table('customers')->where('phone', 'like', '62899%')->delete();
        DB::table('staff_meals')->where('note', 'like', 'BULK%')->delete();
        DB::table('attendances')->where('source_ref', 'like', 'BULK-%')->delete();
        DB::table('reservations')->where('notes', 'like', 'BULK%')->delete();
        DB::table('waiting_list')->where('note', 'like', 'BULK%')->delete();
        DB::table('cash_movements')->where('reason', 'like', 'BULK%')->delete();
        DB::table('system_events')->where('message', 'like', 'BULK%')->delete();
        DB::table('loyalty_ledger')->where('note', 'like', 'BULK%')->delete();
        DB::table('inventory_item_costs')->whereIn(
            'inventory_item_id',
            DB::table('inventory_items')->where('code', 'like', 'BULK-%')->pluck('id'),
        )->delete();
        DB::table('stock_levels')->whereIn(
            'item_id',
            DB::table('inventory_items')->where('code', 'like', 'BULK-%')->pluck('id'),
        )->delete();
        DB::table('inventory_item_uoms')->whereIn(
            'item_id',
            DB::table('inventory_items')->where('code', 'like', 'BULK-%')->pluck('id'),
        )->delete();
        DB::table('inventory_items')->where('code', 'like', 'BULK-%')->delete();

        DB::table('menu_item_branches')->whereIn(
            'menu_item_id',
            DB::table('menu_items')->where('name', 'like', 'BULK %')->pluck('id'),
        )->delete();
        DB::table('menu_items')->where('name', 'like', 'BULK %')->delete();
    }

    // ------------------------------------------------------------------
    // Master data
    // ------------------------------------------------------------------

    private function inventoryItems(): void
    {
        $categories = InventoryCategory::query()->pluck('id')->all();
        $category = $categories[0] ?? null;
        $warehouse = $this->warehouseIds[0] ?? null;
        $now = now();

        $names = ['Beras', 'Ayam Fillet', 'Daging Sapi', 'Telur', 'Minyak Goreng', 'Gula Pasir', 'Garam',
            'Bawang Merah', 'Bawang Putih', 'Cabai Merah', 'Tomat', 'Kentang', 'Wortel', 'Sawi Hijau',
            'Kangkung', 'Tahu', 'Tempe', 'Mie Kering', 'Bihun', 'Kecap Manis', 'Saus Tiram', 'Tepung Terigu',
            'Tepung Bumbu', 'Susu UHT', 'Keju Cheddar', 'Butter', 'Kopi Arabika', 'Kopi Robusta', 'Teh Celup',
            'Sirup Vanila', 'Susu Kental Manis', 'Es Batu', 'Air Mineral', 'Cup Plastik', 'Box Nasi',
            'Kantong Plastik', 'Tissue', 'Sabun Cuci', 'Gas LPG', 'Arang'];

        $uoms = ['g', 'ml', 'pcs'];
        $rows = [];
        $levels = [];
        $costs = [];

        for ($i = 1; $i <= 100; $i++) {
            $base = Str::slug($names[($i - 1) % count($names)], '-');
            $rows[] = [
                'code' => 'BULK-INV-'.str_pad((string) $i, 3, '0', STR_PAD_LEFT).'-'.$base,
                'name' => $names[($i - 1) % count($names)].' Batch '.$i,
                'category_id' => $category,
                'base_uom' => $uoms[$i % 3],
                'yield_pct' => 90 + ($i % 10),
                'shelf_life_days' => 7 + ($i % 60),
                'min_stock' => 500 + ($i * 10),
                'average_cost' => 1_000 + ($i * 137),
                'is_active' => true,
                'created_at' => $now->copy()->subDays($i % 90),
                'updated_at' => $now,
            ];
        }

        foreach (array_chunk($rows, 50) as $chunk) {
            DB::table('inventory_items')->insert($chunk);
        }

        $this->itemIds = DB::table('inventory_items')->where('code', 'like', 'BULK-%')->pluck('id')->all();

        $uomsRows = [];
        foreach ($this->itemIds as $index => $id) {
            $uomsRows[] = ['item_id' => $id, 'uom' => 'pcs', 'factor' => 1, 'is_base' => true, 'created_at' => $now, 'updated_at' => $now];
            $uomsRows[] = ['item_id' => $id, 'uom' => 'kg', 'factor' => 1000, 'is_base' => false, 'created_at' => $now, 'updated_at' => $now];
            if ($warehouse) {
                $levels[] = ['warehouse_id' => $warehouse, 'item_id' => $id, 'qty' => 500 + ($index * 37) % 9000, 'created_at' => $now, 'updated_at' => $now];
            }
            $costs[] = ['branch_id' => $this->branchId, 'inventory_item_id' => $id, 'average_cost' => 1_200 + ($index * 91), 'created_at' => $now, 'updated_at' => $now];
        }

        foreach (array_chunk($uomsRows, 100) as $chunk) {
            DB::table('inventory_item_uoms')->insert($chunk);
        }
        foreach (array_chunk($levels, 100) as $chunk) {
            DB::table('stock_levels')->insert($chunk);
        }
        foreach (array_chunk($costs, 100) as $chunk) {
            DB::table('inventory_item_costs')->insert($chunk);
        }
    }

    private function menuItems(): void
    {
        $categories = MenuCategory::query()->pluck('id')->all();
        if ($categories === []) {
            return;
        }

        $base = ['Nasi Goreng', 'Mie Ayam', 'Ayam Bakar', 'Sate Ayam', 'Es Teh', 'Kopi Susu', 'Pisang Goreng', 'Paket Hemat'];
        $now = now();
        $rows = [];

        for ($i = 1; $i <= 100; $i++) {
            $rows[] = [
                'category_id' => $categories[($i - 1) % count($categories)],
                'name' => 'BULK '.$base[($i - 1) % count($base)].' #'.str_pad((string) $i, 3, '0', STR_PAD_LEFT),
                'description' => 'Menu contoh untuk uji tampilan data.',
                'price' => (15 + ($i % 30)) * 1000,
                'image' => '/products/nasi-goreng.jpg',
                'is_available' => $i % 11 !== 0,
                'is_bestseller' => $i % 7 === 0,
                'has_recipe' => false,
                'created_at' => $now->copy()->subDays($i % 60),
                'updated_at' => $now,
            ];
        }

        DB::table('menu_items')->insert($rows);
        $this->menuIds = DB::table('menu_items')->where('name', 'like', 'BULK %')->pluck('id')->all();

        $branches = [];
        foreach ($this->menuIds as $id) {
            $branches[] = ['menu_item_id' => $id, 'branch_id' => $this->branchId, 'is_available' => true];
            if ($this->branch2Id !== $this->branchId) {
                $branches[] = ['menu_item_id' => $id, 'branch_id' => $this->branch2Id, 'is_available' => true];
            }
        }
        DB::table('menu_item_branches')->insert($branches);
    }

    private function customers(): void
    {
        $now = now();
        $first = ['Andi', 'Budi', 'Citra', 'Dewi', 'Eko', 'Fitri', 'Gita', 'Hadi', 'Indah', 'Joko',
            'Kartika', 'Lukman', 'Maya', 'Nina', 'Oka', 'Putri', 'Rudi', 'Sari', 'Tono', 'Umi'];
        $last = ['Wijaya', 'Santoso', 'Pratama', 'Lestari', 'Nugroho', 'Saputra', 'Ramadhani', 'Halim',
            'Kusuma', 'Siregar', 'Wibowo', 'Anggraini', 'Firmansyah', 'Hidayat', 'Permata'];

        $rows = [];
        $ledger = [];
        for ($i = 1; $i <= 100; $i++) {
            $rows[] = [
                'name' => $first[($i - 1) % count($first)].' '.$last[($i * 3) % count($last)],
                'phone' => '62899'.str_pad((string) $i, 7, '0', STR_PAD_LEFT),
                'email' => 'pelanggan'.$i.'@mail.test',
                'birth_date' => now()->subYears(20 + ($i % 30))->subDays($i % 300)->toDateString(),
                'notes' => $i % 5 === 0 ? 'Pelanggan langganan.' : null,
                'loyalty_points' => ($i * 137) % 5000,
                'is_active' => $i % 13 !== 0,
                'created_at' => $now->copy()->subDays($i % 180),
                'updated_at' => $now,
            ];
        }

        DB::table('customers')->insert($rows);

        $customers = DB::table('customers')->where('phone', 'like', '62899%')->get();
        foreach ($customers as $index => $customer) {
            $ledger[] = [
                'customer_id' => $customer->id,
                'order_id' => null,
                'type' => $index % 4 === 0 ? 'redeem' : 'earn',
                'points' => $index % 4 === 0 ? -(50 + $index) : 100 + $index,
                'balance_after' => $customer->loyalty_points,
                'note' => 'BULK penyesuaian poin',
                'user_id' => $this->userId[0] ?? null,
                'created_at' => $now->copy()->subDays($index % 40),
            ];
        }
        foreach (array_chunk($ledger, 100) as $chunk) {
            DB::table('loyalty_ledger')->insert($chunk);
        }
    }

    private function vouchers(): void
    {
        $now = now();
        $rows = [];
        for ($i = 1; $i <= 100; $i++) {
            $percent = $i % 2 === 0;
            $rows[] = [
                'code' => 'BULK-VC-'.str_pad((string) $i, 3, '0', STR_PAD_LEFT),
                'label' => 'Voucher demo '.$i,
                'type' => $percent ? 'percent' : 'nominal',
                'value' => $percent ? 5 + ($i % 25) : (5 + ($i % 20)) * 1000,
                'min_purchase' => ($i % 5) * 25_000,
                'max_discount' => $percent ? 50_000 : null,
                'valid_from' => now()->subDays(30)->toDateString(),
                'valid_to' => now()->addDays(60 + $i)->toDateString(),
                'usage_limit' => 100 + $i,
                'used_count' => $i % 40,
                'is_active' => $i % 9 !== 0,
                'created_at' => $now->copy()->subDays($i % 30),
                'updated_at' => $now,
            ];
        }
        DB::table('vouchers')->insert($rows);
    }

    // ------------------------------------------------------------------
    // Transaksi
    // ------------------------------------------------------------------

    private function orders(): void
    {
        $menu = MenuItem::query()->get(['id', 'name', 'price'])->values();
        if ($menu->isEmpty() || $this->userId === []) {
            return;
        }

        $now = now();
        $statuses = ['paid', 'paid', 'paid', 'paid', 'open', 'void'];
        $channels = ['pos', 'pos', 'qr', 'online'];
        $tables = DB::table('dining_tables')->where('branch_id', $this->branchId)->pluck('id')->all();
        $customers = DB::table('customers')->where('phone', 'like', '62899%')->pluck('id')->all();

        for ($i = 1; $i <= 120; $i++) {
            $created = $now->copy()->subDays(($i - 1) % 45)->setTime(9 + ($i % 12), ($i * 7) % 60);
            $status = $statuses[($i - 1) % count($statuses)];
            $type = ['dine_in', 'dine_in', 'takeaway', 'delivery'][$i % 4];

            $items = [];
            $subtotal = 0;
            $lineCount = 1 + ($i % 4);
            for ($line = 0; $line < $lineCount; $line++) {
                $product = $menu[($i * 3 + $line) % $menu->count()];
                $qty = 1 + (($i + $line) % 3);
                $lineTotal = $product->price * $qty;
                $subtotal += $lineTotal;
                $items[] = [
                    'menu_item_id' => $product->id,
                    'name' => $product->name,
                    'unit_price' => $product->price,
                    'base_price' => $product->price,
                    'qty' => $qty,
                    'line_total' => $lineTotal,
                    'kitchen_status' => $status === 'paid' ? 'served' : ['queued', 'cooking', 'ready'][$line % 3],
                    'station' => $line % 3 === 2 ? 'bar' : 'kitchen',
                ];
            }

            $service = (int) round($subtotal * 0.05);
            $tax = (int) round(($subtotal + $service) * 0.10);
            $grand = $subtotal + $service + $tax;

            $branchForOrder = $i % 2 === 0 ? $this->branch2Id : $this->branchId;
            $orderId = DB::table('orders')->insertGetId([
                'code' => 'BULK-ORD-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'branch_id' => $branchForOrder,
                'shift_id' => $branchForOrder !== $this->branchId || $this->shiftIds === []
                    ? null
                    : $this->shiftIds[$i % count($this->shiftIds)],
                'user_id' => $this->userId[$i % count($this->userId)],
                'table_id' => $type === 'dine_in' && $tables !== [] ? $tables[$i % count($tables)] : null,
                'type' => $type,
                'guest_count' => 1 + ($i % 5),
                'customer_name' => 'Pelanggan Bulk '.$i,
                'customer_phone' => '62899'.str_pad((string) $i, 7, '0', STR_PAD_LEFT),
                'customer_id' => $customers === [] ? null : $customers[$i % count($customers)],
                'status' => $status,
                'subtotal' => $subtotal,
                'discount_total' => 0,
                'service_total' => $service,
                'tax_total' => $tax,
                'grand_total' => $grand,
                'paid_at' => $status === 'paid' ? $created->copy()->addMinutes(40) : null,
                'voided_at' => $status === 'void' ? $created->copy()->addMinutes(20) : null,
                'void_reason' => $status === 'void' ? 'Salah input (data demo)' : null,
                'channel' => $channels[$i % count($channels)],
                'address' => $type === 'delivery' ? 'Jl. Demo No. '.$i : null,
                'created_at' => $created,
                'updated_at' => $created,
            ]);

            foreach ($items as $item) {
                DB::table('order_items')->insert($item + [
                    'order_id' => $orderId,
                    'discount_total' => 0,
                    'variants_total' => 0,
                    'created_at' => $created,
                    'updated_at' => $created,
                ]);
            }

            if ($status === 'paid') {
                DB::table('payments')->insert([
                    'order_id' => $orderId,
                    'method' => ['tunai', 'qris', 'card', 'transfer'][$i % 4],
                    'amount' => $grand,
                    'tendered' => $grand,
                    'change_amount' => 0,
                    'user_id' => $this->userId[$i % count($this->userId)],
                    'paid_at' => $created->copy()->addMinutes(40),
                    'created_at' => $created,
                    'updated_at' => $created,
                ]);
            }

            DB::table('order_events')->insert([
                'order_id' => $orderId,
                'type' => $status === 'paid' ? 'paid' : 'created',
                'payload' => json_encode(['by' => 'BulkDemoSeeder']),
                'user_id' => $this->userId[$i % count($this->userId)],
                'created_at' => $created,
            ]);
        }
    }

    /** Isi beberapa meja dengan order terbuka agar bill realtime terlihat. */
    private function occupyTables(): void
    {
        $tables = DB::table('dining_tables')
            ->where('branch_id', $this->branchId)
            ->orderBy('id')
            ->limit(3)
            ->pluck('id')
            ->all();

        $orders = DB::table('orders')
            ->where('code', 'like', 'BULK-%')
            ->where('status', 'open')
            ->orderBy('id')
            ->limit(count($tables))
            ->get(['id', 'grand_total']);

        foreach ($tables as $index => $tableId) {
            $order = $orders[$index] ?? null;
            if (! $order) {
                break;
            }

            DB::table('dining_tables')->where('id', $tableId)->update([
                'status' => $index === 0 ? 'occupied' : 'bill_printed',
                'current_order_id' => $order->id,
                'occupied_at' => now()->subMinutes(20 + ($index * 15)),
                'pax' => 2 + $index,
                'updated_at' => now(),
            ]);
        }
    }

    private function cashMovements(): void
    {
        if ($this->shiftIds === []) {
            return;
        }

        $now = now();
        $rows = [];
        for ($i = 1; $i <= 100; $i++) {
            $rows[] = [
                'shift_id' => $this->shiftIds[$i % count($this->shiftIds)],
                'type' => $i % 3 === 0 ? 'out' : 'in',
                'amount' => (5 + ($i % 40)) * 10_000,
                'reason' => 'BULK kas kecil #'.$i,
                'user_id' => $this->userId[$i % count($this->userId)],
                'created_at' => $now->copy()->subDays($i % 30),
                'updated_at' => $now,
            ];
        }
        foreach (array_chunk($rows, 100) as $chunk) {
            DB::table('cash_movements')->insert($chunk);
        }
    }

    // ------------------------------------------------------------------
    // Purchasing
    // ------------------------------------------------------------------

    private function suppliers(): void
    {
        $now = now();
        $areas = ['Jakarta', 'Bandung', 'Bekasi', 'Tangerang', 'Bogor', 'Depok', 'Surabaya', 'Semarang'];
        $rows = [];
        for ($i = 1; $i <= 100; $i++) {
            $rows[] = [
                'code' => 'BULK-SUP-'.str_pad((string) $i, 3, '0', STR_PAD_LEFT),
                'name' => 'PT Supplier Demo '.$i,
                'phone' => '021-555'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'email' => 'sales'.$i.'@supplier.test',
                'address' => 'Jl. Raya '.$areas[$i % count($areas)].' No. '.$i,
                'payment_term_days' => [0, 7, 14, 30][$i % 4],
                'is_active' => $i % 11 !== 0,
                'branch_id' => $this->branchId,
                'created_at' => $now->copy()->subDays($i % 120),
                'updated_at' => $now,
            ];
        }
        foreach (array_chunk($rows, 50) as $chunk) {
            DB::table('suppliers')->insert($chunk);
        }
    }

    private function purchaseOrders(): void
    {
        $suppliers = DB::table('suppliers')->where('code', 'like', 'BULK-%')->pluck('id')->all();
        $items = DB::table('inventory_items')->where('code', 'like', 'BULK-%')->get(['id', 'base_uom', 'average_cost']);
        if ($suppliers === [] || $items->isEmpty()) {
            return;
        }

        $now = now();
        $statuses = ['draft', 'submitted', 'approved', 'received', 'cancelled'];

        for ($i = 1; $i <= 100; $i++) {
            $date = $now->copy()->subDays(($i - 1) % 60);
            $status = $statuses[$i % count($statuses)];

            $lines = [];
            $subtotal = 0;
            for ($line = 0; $line < 3; $line++) {
                $item = $items[($i * 2 + $line) % $items->count()];
                $qty = 5 + (($i + $line) % 20);
                $unit = $item->average_cost;
                $total = $qty * $unit;
                $subtotal += $total;
                $lines[] = [
                    'inventory_item_id' => $item->id,
                    'qty' => $qty,
                    'uom' => $item->base_uom,
                    'unit_price' => $unit,
                    'line_total' => $total,
                    'received_qty' => $status === 'received' ? $qty : 0,
                ];
            }

            $tax = (int) round($subtotal * 0.11);

            $poId = DB::table('purchase_orders')->insertGetId([
                'code' => 'BULK-PO-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'branch_id' => $this->branchId,
                'supplier_id' => $suppliers[$i % count($suppliers)],
                'status' => $status,
                'order_date' => $date->toDateString(),
                'expected_date' => $date->copy()->addDays(3)->toDateString(),
                'subtotal' => $subtotal,
                'tax_total' => $tax,
                'total' => $subtotal + $tax,
                'created_by' => $this->userId[$i % count($this->userId)],
                'approved_by' => in_array($status, ['approved', 'received'], true) ? $this->userId[0] : null,
                'note' => 'Data demo PO #'.$i,
                'created_at' => $date,
                'updated_at' => $date,
            ]);

            foreach ($lines as $line) {
                DB::table('purchase_order_items')->insert($line + [
                    'purchase_order_id' => $poId,
                    'created_at' => $date,
                    'updated_at' => $date,
                ]);
            }
        }
    }

    private function goodsReceipts(): void
    {
        $warehouse = $this->warehouseIds[0] ?? null;
        $items = DB::table('inventory_items')->where('code', 'like', 'BULK-%')->get(['id', 'average_cost']);
        if (! $warehouse || $items->isEmpty()) {
            return;
        }

        $suppliers = DB::table('suppliers')->where('code', 'like', 'BULK-%')->pluck('id')->all();
        $pos = DB::table('purchase_orders')->where('code', 'like', 'BULK-%')->where('status', 'received')->get(['id', 'supplier_id']);
        $now = now();

        for ($i = 1; $i <= 100; $i++) {
            $date = $now->copy()->subDays(($i - 1) % 50)->setTime(8, 30);
            $fromPo = $pos->isNotEmpty() && $i % 2 === 0;
            $po = $fromPo ? $pos[$i % $pos->count()] : null;

            $grnId = DB::table('goods_receipts')->insertGetId([
                'code' => 'BULK-GRN-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'purchase_order_id' => $po?->id,
                'branch_id' => $this->branchId,
                'warehouse_id' => $warehouse,
                'supplier_id' => $po?->supplier_id ?? ($suppliers === [] ? null : $suppliers[$i % count($suppliers)]),
                'type' => $fromPo ? 'po' : 'dsd',
                'received_at' => $date,
                'received_by' => $this->userId[$i % count($this->userId)],
                'note' => 'Penerimaan demo #'.$i,
                'created_at' => $date,
                'updated_at' => $date,
            ]);

            for ($line = 0; $line < 2; $line++) {
                $item = $items[($i + $line * 3) % $items->count()];
                DB::table('goods_receipt_items')->insert([
                    'goods_receipt_id' => $grnId,
                    'inventory_item_id' => $item->id,
                    'qty' => 5 + (($i + $line) % 25),
                    'unit_cost' => $item->average_cost,
                    'expiry_date' => $date->copy()->addDays(30 + ($i % 200))->toDateString(),
                    'created_at' => $date,
                    'updated_at' => $date,
                ]);
            }
        }
    }

    // ------------------------------------------------------------------
    // Inventory operasional
    // ------------------------------------------------------------------

    private function opnames(): void
    {
        $warehouse = $this->warehouseIds[0] ?? null;
        $items = DB::table('inventory_items')->pluck('id', 'average_cost')->all();
        if (! $warehouse) {
            return;
        }

        $itemRows = DB::table('inventory_items')->get(['id', 'average_cost'])->values();
        if ($itemRows->isEmpty()) {
            return;
        }

        $now = now();
        $statuses = ['draft', 'counting', 'submitted', 'approved'];

        for ($i = 1; $i <= 100; $i++) {
            $date = $now->copy()->subDays(($i - 1) % 70);
            $status = $statuses[$i % count($statuses)];

            $opnameId = DB::table('stock_opnames')->insertGetId([
                'branch_id' => $this->branchId,
                'warehouse_id' => $warehouse,
                'code' => 'BULK-OPN-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'status' => $status,
                'counted_by' => $this->userId[$i % count($this->userId)],
                'approved_by' => $status === 'approved' ? $this->userId[0] : null,
                'approved_at' => $status === 'approved' ? $date->copy()->addHours(5) : null,
                'note' => 'Opname demo #'.$i,
                'created_at' => $date,
                'updated_at' => $date,
            ]);

            for ($line = 0; $line < 5; $line++) {
                $item = $itemRows[($i * 2 + $line) % $itemRows->count()];
                $system = 100 + (($i + $line) % 400);
                $counted = in_array($status, ['submitted', 'approved'], true) ? $system - (($i + $line) % 7) : null;
                DB::table('stock_opname_items')->insert([
                    'opname_id' => $opnameId,
                    'inventory_item_id' => $item->id,
                    'system_qty' => $system,
                    'counted_qty' => $counted,
                    'difference' => $counted === null ? 0 : $counted - $system,
                    'unit_cost' => $item->average_cost,
                    'created_at' => $date,
                    'updated_at' => $date,
                ]);
            }
        }
    }

    private function transfers(): void
    {
        $items = DB::table('inventory_items')->get(['id', 'average_cost'])->values();
        if ($items->isEmpty() || $this->branch2Id === $this->branchId) {
            return;
        }

        $now = now();
        $statuses = ['draft', 'in_transit', 'received', 'cancelled'];

        for ($i = 1; $i <= 100; $i++) {
            $date = $now->copy()->subDays(($i - 1) % 50);
            $status = $statuses[$i % count($statuses)];

            $transferId = DB::table('stock_transfers')->insertGetId([
                'code' => 'BULK-TRF-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'from_branch_id' => $this->branchId,
                'to_branch_id' => $this->branch2Id,
                'status' => $status,
                'requested_by' => $this->userId[$i % count($this->userId)],
                'approved_by' => in_array($status, ['in_transit', 'received'], true) ? $this->userId[0] : null,
                'sent_at' => in_array($status, ['in_transit', 'received'], true) ? $date->copy()->addHours(2) : null,
                'received_at' => $status === 'received' ? $date->copy()->addHours(6) : null,
                'note' => 'Transfer demo #'.$i,
                'created_at' => $date,
                'updated_at' => $date,
            ]);

            for ($line = 0; $line < 3; $line++) {
                $item = $items[($i + $line * 5) % $items->count()];
                $qty = 10 + (($i + $line) % 40);
                DB::table('stock_transfer_items')->insert([
                    'transfer_id' => $transferId,
                    'inventory_item_id' => $item->id,
                    'qty' => $qty,
                    'unit_cost' => $item->average_cost,
                    'received_qty' => $status === 'received' ? $qty : 0,
                    'created_at' => $date,
                    'updated_at' => $date,
                ]);
            }
        }
    }

    private function staffMeals(): void
    {
        $items = DB::table('inventory_items')->get(['id', 'average_cost'])->values();
        if ($items->isEmpty()) {
            return;
        }

        $now = now();
        $rows = [];
        for ($i = 1; $i <= 120; $i++) {
            $item = $items[$i % $items->count()];
            $qty = 1 + ($i % 3);
            $rows[] = [
                'branch_id' => $this->branchId,
                'user_id' => $this->userId[$i % count($this->userId)],
                'inventory_item_id' => $item->id,
                'qty' => $qty,
                'unit_cost' => $item->average_cost,
                'note' => 'BULK makan karyawan #'.$i,
                'created_at' => $now->copy()->subDays($i % 45),
                'updated_at' => $now,
            ];
        }
        foreach (array_chunk($rows, 100) as $chunk) {
            DB::table('staff_meals')->insert($chunk);
        }
    }

    // ------------------------------------------------------------------
    // CRM & tim
    // ------------------------------------------------------------------

    private function attendances(): void
    {
        $now = now();
        $rows = [];
        for ($i = 1; $i <= 120; $i++) {
            $day = $now->copy()->subMinutes($i * 5);
            $rows[] = [
                'branch_id' => $i % 2 === 1 ? $this->branchId : $this->branch2Id,
                'user_id' => $this->userId[$i % count($this->userId)],
                'type' => $i % 2 === 0 ? 'in' : 'out',
                'method' => ['pin', 'qr', 'gps'][$i % 3],
                'at' => $day,
                'lat' => -6.2 + ($i % 9) / 1000,
                'lng' => 106.8 + ($i % 9) / 1000,
                'accuracy' => 10 + ($i % 20),
                'device' => 'Demo device',
                'source_ref' => 'BULK-ATT-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'created_at' => $day,
            ];
        }
        foreach (array_chunk($rows, 100) as $chunk) {
            DB::table('attendances')->insert($chunk);
        }
    }

    private function reservations(): void
    {
        $now = now();
        $statuses = ['pending', 'confirmed', 'seated', 'cancelled'];
        $rows = [];
        for ($i = 1; $i <= 100; $i++) {
            $start = $i % 2 === 1
                ? $now->copy()->addHours(($i % 6) + 1)->minute(0)->second(0)
                : $now->copy()->addDays(($i % 14) - 7)->setTime(11 + ($i % 10), $i % 2 === 0 ? 0 : 30);
            $rows[] = [
                'branch_id' => $i % 2 === 1 ? $this->branchId : $this->branch2Id,
                'customer_name' => 'Reservasi Demo '.$i,
                'phone' => '62877'.str_pad((string) $i, 7, '0', STR_PAD_LEFT),
                'pax' => 2 + ($i % 8),
                'slot_start' => $start,
                'slot_end' => $start->copy()->addMinutes(90),
                'status' => $statuses[$i % count($statuses)],
                'deposit_required' => $i % 3 === 0 ? 100_000 : 0,
                'deposit_paid' => $i % 3 === 0 ? ($i % 6 === 3 ? 40_000 : 100_000) : 0,
                'notes' => 'BULK reservasi #'.$i,
                'created_by' => $this->userId[$i % count($this->userId)],
                'created_at' => $now->copy()->subDays($i % 10),
                'updated_at' => $now,
            ];
        }
        foreach (array_chunk($rows, 100) as $chunk) {
            DB::table('reservations')->insert($chunk);
        }
    }

    private function waitingList(): void
    {
        $now = now();
        $statuses = ['waiting', 'notified', 'seated', 'cancelled'];
        $rows = [];
        for ($i = 1; $i <= 100; $i++) {
            $joined = $i % 2 === 1
                ? $now->copy()->subMinutes($i * 3)
                : $now->copy()->subDays($i % 20)->setTime(18, $i % 60);
            $rows[] = [
                'branch_id' => $i % 2 === 1 ? $this->branchId : $this->branch2Id,
                'name' => 'Antrian Demo '.$i,
                'phone' => '62866'.str_pad((string) $i, 7, '0', STR_PAD_LEFT),
                'pax' => 1 + ($i % 6),
                'status' => $statuses[$i % count($statuses)],
                'joined_at' => $joined,
                'notified_at' => $i % 2 === 0 ? $joined->copy()->addMinutes(15) : null,
                'note' => 'BULK waiting #'.$i,
                'created_at' => $joined,
                'updated_at' => $joined,
            ];
        }
        foreach (array_chunk($rows, 100) as $chunk) {
            DB::table('waiting_list')->insert($chunk);
        }
    }

    private function systemEvents(): void
    {
        $now = now();
        $levels = ['info', 'warning', 'error', 'info'];
        $messages = [
            'Pembayaran berhasil diproses',
            'Sinkronisasi perangkat selesai',
            'Stok bahan di bawah minimum',
            'Percobaan login PIN gagal',
            'Laporan harian dibuat',
        ];
        $rows = [];
        for ($i = 1; $i <= 120; $i++) {
            $at = $now->copy()->subHours($i * 2);
            $rows[] = [
                'level' => $levels[$i % count($levels)],
                'source' => ['api', 'pos', 'web', 'sync'][$i % 4],
                'message' => 'BULK '.$messages[$i % count($messages)].' #'.$i,
                'context' => json_encode(['seeder' => 'BulkDemoSeeder', 'index' => $i]),
                'user_id' => $this->userId[$i % count($this->userId)],
                'ip' => '10.0.0.'.($i % 250),
                'url' => '/api/orders',
                'created_at' => $at,
            ];
        }
        foreach (array_chunk($rows, 100) as $chunk) {
            DB::table('system_events')->insert($chunk);
        }
    }

    private function report(): void
    {
        $tables = [
            'customers' => "phone like '62899%'",
            'orders' => "code like 'BULK-%'",
            'orders_items' => null,
            'suppliers' => "code like 'BULK-%'",
            'purchase_orders' => "code like 'BULK-%'",
            'goods_receipts' => "code like 'BULK-%'",
            'stock_opnames' => "code like 'BULK-%'",
            'stock_transfers' => "code like 'BULK-%'",
            'staff_meals' => "note like 'BULK%'",
            'attendances' => "source_ref like 'BULK-%'",
            'reservations' => "notes like 'BULK%'",
            'waiting_list' => "note like 'BULK%'",
            'vouchers' => "code like 'BULK-%'",
            'inventory_items' => "code like 'BULK-%'",
            'menu_items' => "name like 'BULK %'",
            'system_events' => "message like 'BULK%'",
            'loyalty_ledger' => "note like 'BULK%'",
            'cash_movements' => "reason like 'BULK%'",
        ];

        foreach ($tables as $table => $where) {
            if ($where === null) {
                continue;
            }
            $count = DB::table($table)->whereRaw($where)->count();
            $this->command?->line(sprintf('  %-22s %d', $table, $count));
        }
    }
}
