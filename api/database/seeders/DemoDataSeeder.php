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

        $this->user('owner@resto.test', 'Arif Nugroho', 'owner', null, pin: '0000');
        $this->user('manager.jakarta@resto.test', 'Rina Kartika', 'branch_manager', $jakarta->id, pin: '9999');

        // Kasir = nama orang, terikat ke cabangnya masing-masing.
        $this->user('kasir@resto.test', 'Andi Pratama', 'kasir', $jakarta->id, pin: '1234');
        $this->user('kasir.bandung@resto.test', 'Sinta Maharani', 'kasir', $bandung?->id, pin: '2345');
        $this->user('waiter@resto.test', 'Bagas Prasetyo', 'waiter', $jakarta->id);
        $this->user('waiter2@resto.test', 'Nadia Putri', 'waiter', $jakarta->id);
        $this->user('waiter3@resto.test', 'Fajar Ramadhan', 'waiter', $jakarta->id);
    }

    private function user(
        string $email,
        string $name,
        string $role,
        ?int $branchId,
        ?string $pin = null,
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

        return $user;
    }
}
