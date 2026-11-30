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

        $this->user('owner@resto.test', 'Owner Demo', 'owner', null);
        $this->user('manager.jakarta@resto.test', 'Branch Manager Jakarta', 'branch_manager', $jakarta->id);
        $this->user('kasir@resto.test', 'Kasir Jakarta', 'kasir', $jakarta->id, pin: '1234');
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
