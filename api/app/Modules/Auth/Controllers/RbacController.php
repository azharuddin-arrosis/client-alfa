<?php

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Admin RBAC: kelola role, permission per role, dan penugasan role ke user.
 *
 * Semua endpoint mensyaratkan permission `user.manage`. Role bawaan (lihat
 * DEFAULT_ROLES) boleh diubah daftar permission-nya, tetapi tidak boleh
 * dihapus maupun diganti namanya.
 */
class RbacController extends Controller
{
    /** Role bawaan seeder — nama tidak boleh diubah / dihapus. */
    private const DEFAULT_ROLES = [
        'owner',
        'area_manager',
        'branch_manager',
        'kasir',
        'waiter',
        'kitchen',
        'gudang',
        'purchasing',
        'finance',
    ];

    public function roles(Request $request): JsonResponse
    {
        $this->authorizeManage($request);

        $roles = Role::query()
            ->where('guard_name', 'web')
            ->with('permissions:id,name')
            ->get()
            ->sortBy(fn (Role $role) => array_search($role->name, self::DEFAULT_ROLES, true) === false
                ? PHP_INT_MAX
                : array_search($role->name, self::DEFAULT_ROLES, true))
            ->values();

        $counts = DB::table('model_has_roles')
            ->where('model_type', User::class)
            ->whereIn('role_id', $roles->pluck('id'))
            ->groupBy('role_id')
            ->select('role_id', DB::raw('count(*) as total'))
            ->pluck('total', 'role_id');

        return response()->json([
            'data' => $roles->map(fn (Role $role) => [
                'id' => $role->id,
                'name' => $role->name,
                'is_default' => in_array($role->name, self::DEFAULT_ROLES, true),
                'users_count' => (int) ($counts[$role->id] ?? 0),
                'permissions' => $role->permissions->pluck('name')->values(),
            ]),
        ]);
    }

    public function permissions(Request $request): JsonResponse
    {
        $this->authorizeManage($request);

        $names = Permission::query()
            ->where('guard_name', 'web')
            ->orderBy('name')
            ->pluck('name');

        $groups = $names
            ->groupBy(fn (string $name) => str_contains($name, '.') ? explode('.', $name, 2)[0] : 'lainnya')
            ->map(fn ($items, string $prefix) => [
                'key' => $prefix,
                'label' => ucfirst(str_replace('_', ' ', $prefix)),
                'permissions' => $items->values(),
            ])
            ->values();

        return response()->json(['data' => $groups]);
    }

    public function storeRole(Request $request): JsonResponse
    {
        $this->authorizeManage($request);

        $validated = $request->validate([
            'name' => [
                'required', 'string', 'max:50', 'regex:/^[a-z][a-z0-9_]*$/',
                Rule::unique('roles', 'name')->where('guard_name', 'web'),
                Rule::notIn(self::DEFAULT_ROLES),
            ],
            'permissions' => ['sometimes', 'array'],
            'permissions.*' => ['string', Rule::exists('permissions', 'name')->where('guard_name', 'web')],
        ]);

        $role = Role::create(['name' => $validated['name'], 'guard_name' => 'web']);
        $role->syncPermissions($validated['permissions'] ?? []);
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        return response()->json([
            'data' => [
                'id' => $role->id,
                'name' => $role->name,
                'is_default' => false,
                'users_count' => 0,
                'permissions' => $role->permissions->pluck('name')->values(),
            ],
        ], 201);
    }

    public function updateRole(Request $request, Role $role): JsonResponse
    {
        $this->authorizeManage($request);
        $this->ensureWebRole($role);

        $validated = $request->validate([
            'permissions' => ['present', 'array'],
            'permissions.*' => ['string', Rule::exists('permissions', 'name')->where('guard_name', 'web')],
        ]);

        $role->syncPermissions($validated['permissions']);
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        return response()->json([
            'data' => [
                'id' => $role->id,
                'name' => $role->name,
                'is_default' => in_array($role->name, self::DEFAULT_ROLES, true),
                'permissions' => $role->permissions()->pluck('name')->values(),
            ],
        ]);
    }

    public function destroyRole(Request $request, Role $role): JsonResponse
    {
        $this->authorizeManage($request);
        $this->ensureWebRole($role);

        abort_if(in_array($role->name, self::DEFAULT_ROLES, true), 422, 'Role bawaan tidak boleh dihapus.');

        $inUse = DB::table('model_has_roles')
            ->where('role_id', $role->id)
            ->where('model_type', User::class)
            ->count();

        abort_if($inUse > 0, 422, "Role masih dipakai {$inUse} pengguna.");

        $role->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        return response()->json(['data' => ['deleted' => true]]);
    }

    public function user(Request $request, User $user): JsonResponse
    {
        $this->authorizeManage($request);

        $user->loadMissing('branch');

        return response()->json([
            'data' => [
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'branch_id' => $user->branch_id,
                    'branch' => $user->branch?->only(['id', 'name', 'code']),
                    'is_active' => (bool) $user->is_active,
                ],
                'roles' => $user->getRoleNames()->values(),
                'direct_permissions' => $user->getDirectPermissions()->pluck('name')->values(),
                'permissions' => $user->getAllPermissions()->pluck('name')->values(),
            ],
        ]);
    }

    public function updateUserRoles(Request $request, User $user): JsonResponse
    {
        $this->authorizeManage($request);

        $validated = $request->validate([
            'roles' => ['required', 'array', 'min:1'],
            'roles.*' => ['string', Rule::exists('roles', 'name')->where('guard_name', 'web')],
        ]);

        $actor = $request->user();
        $roles = array_values(array_unique($validated['roles']));

        // Jangan biarkan owner kehilangan role owner dari akunnya sendiri.
        if ($actor->id === $user->id && $user->hasRole('owner') && ! in_array('owner', $roles, true)) {
            abort(422, 'Tidak bisa mencabut role owner dari akun sendiri.');
        }

        // Cegah eskalasi: hanya owner yang boleh memberikan role owner.
        if (in_array('owner', $roles, true) && ! $actor->hasRole('owner')) {
            abort(403, 'Hanya owner yang boleh memberikan role owner.');
        }

        $user->syncRoles($roles);
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        return response()->json([
            'data' => [
                'user_id' => $user->id,
                'roles' => $user->getRoleNames()->values(),
                'permissions' => $user->getAllPermissions()->pluck('name')->values(),
            ],
        ]);
    }

    public function matrix(Request $request): JsonResponse
    {
        $this->authorizeManage($request);

        $roles = Role::query()
            ->where('guard_name', 'web')
            ->with('permissions:id,name')
            ->get()
            ->sortBy(fn (Role $role) => array_search($role->name, self::DEFAULT_ROLES, true) === false
                ? PHP_INT_MAX
                : array_search($role->name, self::DEFAULT_ROLES, true))
            ->values();

        $permissions = Permission::query()
            ->where('guard_name', 'web')
            ->orderBy('name')
            ->pluck('name')
            ->groupBy(fn (string $name) => str_contains($name, '.') ? explode('.', $name, 2)[0] : 'lainnya')
            ->map(fn ($items, string $prefix) => [
                'key' => $prefix,
                'label' => ucfirst(str_replace('_', ' ', $prefix)),
                'permissions' => $items->values(),
            ])
            ->values();

        return response()->json([
            'data' => [
                'permissions' => $permissions,
                'roles' => $roles->map(fn (Role $role) => [
                    'id' => $role->id,
                    'name' => $role->name,
                    'is_default' => in_array($role->name, self::DEFAULT_ROLES, true),
                    'permissions' => $role->permissions->pluck('name')->values(),
                ]),
            ],
        ]);
    }

    private function authorizeManage(Request $request): void
    {
        abort_unless($request->user()?->can('user.manage'), 403);
    }

    private function ensureWebRole(Role $role): void
    {
        abort_unless($role->guard_name === 'web', 404);
    }
}
