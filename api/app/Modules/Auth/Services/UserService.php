<?php

namespace App\Modules\Auth\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

class UserService
{
    public function create(array $data): User
    {
        return DB::transaction(function () use ($data) {
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['password'],
                'branch_id' => $data['branch_id'] ?? null,
                'is_active' => $data['is_active'] ?? true,
            ]);

            if (! empty($data['pin'])) {
                $user->setPin($data['pin']);
                $user->save();
            }

            $user->syncRoles([$data['role']]);

            return $user->load('branch', 'roles', 'permissions');
        });
    }

    public function update(User $user, array $data): User
    {
        return DB::transaction(function () use ($user, $data) {
            $user->fill(array_intersect_key($data, array_flip([
                'name', 'email', 'password', 'branch_id', 'is_active',
            ])));

            if (! empty($data['pin'])) {
                $user->setPin($data['pin']);
            }

            $user->save();

            if (isset($data['role'])) {
                $user->syncRoles([$data['role']]);
            }

            return $user->load('branch', 'roles', 'permissions');
        });
    }
}
