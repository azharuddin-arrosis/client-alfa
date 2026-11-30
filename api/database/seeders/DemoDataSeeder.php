<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        $jakarta = Branch::updateOrCreate(
            ['code' => 'CBG-01'],
            [
                'name' => 'Resto Jakarta Pusat',
                'area' => 'Jakarta',
                'timezone' => 'Asia/Jakarta',
                'is_active' => true,
            ],
        );

        Branch::updateOrCreate(
            ['code' => 'CBG-02'],
            [
                'name' => 'Resto Bandung',
                'area' => 'Jawa Barat',
                'timezone' => 'Asia/Jakarta',
                'is_active' => true,
            ],
        );

        $bandung = Branch::withoutGlobalScopes()->where('code', 'CBG-02')->first();

        $this->user('owner@resto.test', 'Arif Nugroho', 'owner', null, pin: '1111', code: 'OWN-001');
        $this->user('manager.jakarta@resto.test', 'Rina Kartika', 'branch_manager', $jakarta->id, pin: '1111', code: 'MGR-001');

        // Kasir = nama orang, terikat ke cabangnya masing-masing.
        $this->user('kasir@resto.test', 'Andi Pratama', 'kasir', $jakarta->id, pin: '1111', code: 'KSR-001');
        $this->user('kasir.bandung@resto.test', 'Sinta Maharani', 'kasir', $bandung?->id, pin: '1111', code: 'KSR-002');
        $this->user('waiter@resto.test', 'Bagas Prasetyo', 'waiter', $jakarta->id, pin: '1111', code: 'WTR-001');
        $this->user('waiter2@resto.test', 'Nadia Putri', 'waiter', $jakarta->id, pin: '1111', code: 'WTR-002');
        $this->user('waiter3@resto.test', 'Fajar Ramadhan', 'waiter', $jakarta->id, pin: '1111', code: 'WTR-003');
        $this->user('kitchen@resto.test', 'Bayu Setiawan', 'kitchen', $jakarta->id, pin: '1111', code: 'KTC-001');

        // Akun demo role terbatas untuk uji RBAC menu (gudang tidak lihat laporan penjualan/pengaturan).
        $this->user('gudang@resto.test', 'Yudi Saputra', 'gudang', $jakarta->id, pin: '1111', code: 'GDG-001');
        $this->user('finance@resto.test', 'Lestari Dewi', 'finance', $jakarta->id, pin: '1111', code: 'FIN-001');

        // Perangkat POS demo untuk cabang Jakarta.
        \App\Modules\Pos\Models\PosDevice::updateOrCreate(
            ['code' => 'AKTIF-CBG01'],
            ['branch_id' => $jakarta->id, 'name' => 'Tablet Kasir 1', 'mode' => 'pos', 'is_active' => true],
        );

        \App\Modules\Pos\Models\PosDevice::updateOrCreate(
            ['code' => 'AKTIF-WTR01'],
            ['branch_id' => $jakarta->id, 'name' => 'Handheld Waiter 1', 'mode' => 'waiter', 'is_active' => true],
        );

        \App\Modules\Pos\Models\PosDevice::updateOrCreate(
            ['code' => 'AKTIF-KDS01'],
            ['branch_id' => $jakarta->id, 'name' => 'Layar Dapur 1', 'mode' => 'kds', 'is_active' => true],
        );

        // Multi-cabang: kasir Jakarta juga boleh jaga Bandung (contoh rotasi).
        $andi = User::where('email', 'kasir@resto.test')->first();
        if ($andi && $bandung) {
            $andi->branches()->syncWithoutDetaching([
                $jakarta->id => ['is_default' => true],
                $bandung->id => ['is_default' => false],
            ]);
        }
    }

    private function user(
        string $email,
        string $name,
        string $role,
        ?int $branchId,
        ?string $pin = null,
        ?string $code = null,
    ): User {
        $user = User::updateOrCreate(
            ['email' => $email],
            [
                'name' => $name,
                'password' => Hash::make('password'),
                'branch_id' => $branchId,
                'is_active' => true,
            ],
        );

        $user->syncRoles([$role]);

        if ($pin !== null) {
            $user->setPin($pin);
            $user->save();
        }

        if ($code) {
            $user->forceFill(['employee_code' => $code])->save();
        }

        if ($branchId) {
            $user->branches()->syncWithoutDetaching([$branchId => ['is_default' => true]]);
        }

        return $user;
    }
}
