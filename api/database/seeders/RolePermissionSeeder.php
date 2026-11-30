<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RolePermissionSeeder extends Seeder
{
    /**
     * Permission matrix from docs/rbac/rbac.md.
     */
    private const PERMISSIONS = [
        'auth.login',
        'user.manage',
        'menu.read',
        'menu.manage',
        'recipe.manage',
        'order.create',
        'order.read',
        'order.void',
        'order.discount',
        'payment.process',
        'shift.open',
        'shift.close',
        'stock.read',
        'stock.adjust',
        'stock.transfer',
        'stock.opname',
        'stock.waste',
        'po.create',
        'po.approve',
        'grn.create',
        'supplier.manage',
        'report.sales',
        'report.inventory',
        'report.finance',
        'reconcile.approve',
        'tax.manage',
        'branch.manage',
        'promo.manage',
        'loyalty.manage',
        'customer.manage',
        'settings.manage',
        'otp.request',
        'reservation.manage',
        'attendance.manage',
        'attendance.clock',
    ];

    private const ROLES = [
        'owner' => self::PERMISSIONS,
        'area_manager' => [
            'auth.login', 'user.manage', 'menu.read', 'menu.manage', 'recipe.manage',
            'order.create', 'order.read', 'order.void', 'order.discount', 'payment.process',
            'shift.open', 'shift.close',
            'stock.read', 'stock.adjust', 'stock.transfer', 'stock.opname', 'stock.waste',
            'po.create', 'po.approve', 'grn.create', 'supplier.manage',
            'report.sales', 'report.inventory', 'promo.manage', 'loyalty.manage',
            'customer.manage', 'settings.manage', 'otp.request',
            'reservation.manage', 'attendance.manage', 'attendance.clock',
        ],
        'branch_manager' => [
            'auth.login', 'user.manage', 'menu.read', 'menu.manage', 'recipe.manage',
            'order.create', 'order.read', 'order.void', 'order.discount', 'payment.process',
            'shift.open', 'shift.close',
            'stock.read', 'stock.adjust', 'stock.transfer', 'stock.opname', 'stock.waste',
            'po.create', 'po.approve', 'grn.create',
            'report.sales', 'report.inventory', 'promo.manage', 'loyalty.manage',
            'customer.manage', 'settings.manage', 'otp.request',
            'reservation.manage', 'attendance.manage', 'attendance.clock',
        ],
        'kasir' => [
            'auth.login', 'menu.read',
            'order.create', 'order.read', 'order.void', 'order.discount', 'payment.process',
            'shift.open', 'shift.close',
            'customer.manage', 'loyalty.manage', 'otp.request',
            'attendance.clock',
        ],
        'waiter' => [
            'auth.login', 'menu.read',
            'order.create', 'order.read', 'order.discount',
            'attendance.clock',
        ],
        'kitchen' => [
            'auth.login', 'menu.read', 'order.read',
        ],
        'gudang' => [
            'auth.login', 'menu.read', 'recipe.manage',
            'stock.read', 'stock.adjust', 'stock.transfer', 'stock.opname', 'stock.waste',
            'po.create', 'grn.create', 'report.inventory',
        ],
        'purchasing' => [
            'auth.login', 'menu.read',
            'po.create', 'grn.create', 'supplier.manage', 'report.inventory',
        ],
        'finance' => [
            'auth.login', 'user.manage', 'menu.read', 'recipe.manage',
            'order.read', 'order.void', 'order.discount', 'payment.process',
            'shift.open', 'shift.close',
            'stock.read', 'stock.transfer', 'stock.opname', 'stock.waste',
            'po.create', 'po.approve', 'grn.create', 'supplier.manage',
            'report.sales', 'report.inventory', 'report.finance',
            'reconcile.approve', 'tax.manage', 'promo.manage', 'loyalty.manage',
            'settings.manage', 'reservation.manage',
        ],
    ];

    public function run(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach (self::PERMISSIONS as $permission) {
            Permission::findOrCreate($permission, 'web');
        }

        $permissions = Permission::query()->where('guard_name', 'web')->get()->keyBy('name');
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach (self::ROLES as $role => $permissionsList) {
            Role::findOrCreate($role, 'web')->syncPermissions(
                collect($permissionsList)->map(fn (string $name) => $permissions[$name])->all()
            );
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
