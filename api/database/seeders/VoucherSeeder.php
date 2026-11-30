<?php

namespace Database\Seeders;

use App\Modules\Pos\Models\Voucher;
use Illuminate\Database\Seeder;

class VoucherSeeder extends Seeder
{
    public function run(): void
    {
        Voucher::updateOrCreate(['code' => 'HEMAT10'], [
            'label' => 'Diskon 10% (maks 15rb)',
            'type' => 'percent',
            'value' => 10,
            'min_purchase' => 50_000,
            'max_discount' => 15_000,
            'valid_from' => now()->subWeek()->toDateString(),
            'valid_to' => now()->addMonth()->toDateString(),
            'usage_limit' => 500,
            'is_active' => true,
        ]);

        Voucher::updateOrCreate(['code' => 'NGOPI5K'], [
            'label' => 'Potongan Rp 5.000',
            'type' => 'nominal',
            'value' => 5_000,
            'min_purchase' => 25_000,
            'valid_from' => now()->subWeek()->toDateString(),
            'valid_to' => now()->addMonth()->toDateString(),
            'is_active' => true,
        ]);
    }
}
