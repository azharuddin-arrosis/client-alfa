<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $this->call([
            RolePermissionSeeder::class,
            DemoDataSeeder::class,
            InventorySeeder::class,
            MenuSeeder::class,
            VoucherSeeder::class,
            SettingsSeeder::class,
            CustomerSeeder::class,
        ]);
    }
}
