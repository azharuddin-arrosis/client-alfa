<?php

namespace Database\Seeders;

use App\Modules\Crm\Models\Customer;
use App\Modules\Crm\Models\LoyaltyLedger;
use Illuminate\Database\Seeder;

class CustomerSeeder extends Seeder
{
    public function run(): void
    {
        $demo = [
            ['name' => 'Budi Santoso', 'phone' => '081200000001', 'email' => 'budi@example.test', 'birth_date' => '1990-04-12', 'points' => 1250],
            ['name' => 'Siti Aminah', 'phone' => '081200000002', 'email' => 'siti@example.test', 'birth_date' => '1988-09-03', 'points' => 480],
            ['name' => 'Andi Wijaya', 'phone' => '081200000003', 'email' => null, 'birth_date' => null, 'points' => 90],
            ['name' => 'Dewi Lestari', 'phone' => '081200000004', 'email' => 'dewi@example.test', 'birth_date' => '1995-01-27', 'points' => 3200],
            ['name' => 'Rudi Hartono', 'phone' => '081200000005', 'email' => null, 'birth_date' => null, 'points' => 0],
        ];

        foreach ($demo as $row) {
            $customer = Customer::updateOrCreate(
                ['phone' => $row['phone']],
                [
                    'name' => $row['name'],
                    'email' => $row['email'],
                    'birth_date' => $row['birth_date'],
                    'loyalty_points' => $row['points'],
                    'is_active' => true,
                ],
            );

            // Buat riwayat earn awal bila belum ada, supaya saldo cocok dengan ledger.
            if ($row['points'] > 0 && $customer->loyaltyLedger()->count() === 0) {
                LoyaltyLedger::create([
                    'customer_id' => $customer->id,
                    'type' => LoyaltyLedger::TYPE_ADJUST,
                    'points' => $row['points'],
                    'balance_after' => $row['points'],
                    'note' => 'Saldo awal demo',
                ]);
            }
        }
    }
}
