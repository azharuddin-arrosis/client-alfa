<?php

namespace App\Modules\Auth\Support;

use App\Models\User;

/**
 * Definisi menu admin sisi server.
 *
 * Satu sumber kebenaran: item hanya dikirim bila user punya permission yang
 * dipakai endpoint halaman tersebut. Frontend tidak lagi menebak permission,
 * jadi tidak ada lagi menu tampil tapi API menjawab 403.
 */
class Navigation
{
    /**
     * @return list<array{key:string,label:string,items:list<array<string,mixed>>}>
     */
    public static function for(User $user): array
    {
        $groups = self::groups();

        $result = [];

        foreach ($groups as $group) {
            $items = array_values(array_filter(
                $group['items'],
                fn (array $item) => $item['permission'] === null || $user->can($item['permission']),
            ));

            if ($items === []) {
                continue;
            }

            $result[] = [
                'key' => $group['key'],
                'label' => $group['label'],
                'items' => array_map(fn (array $item) => [
                    'label' => $item['label'],
                    'icon' => $item['icon'],
                    'to' => $item['to'] ?? null,
                    'end' => $item['end'] ?? false,
                    'external' => $item['external'] ?? false,
                    'permission' => $item['permission'],
                    'children' => array_values(array_filter(
                        $item['children'] ?? [],
                        fn (array $child) => ($child['permission'] ?? null) === null || $user->can($child['permission']),
                    )),
                ], $items),
            ];
        }

        return $result;
    }

    /**
     * @return list<array{key:string,label:string,items:list<array<string,mixed>>}>
     */
    private static function groups(): array
    {
        return [
            [
                'key' => 'operasional',
                'label' => 'Operasional Harian',
                'items' => [
                    ['label' => 'Dashboard', 'icon' => 'dashboard', 'to' => '/admin', 'end' => true, 'permission' => 'report.sales'],
                    ['label' => 'POS (Kasir)', 'icon' => 'pos', 'to' => '/pos/open', 'external' => true, 'permission' => 'order.create'],
                    ['label' => 'Transaksi', 'icon' => 'receipt', 'to' => '/admin/orders', 'permission' => 'order.read'],
                    ['label' => 'KDS Dapur & Bar', 'icon' => 'kitchen', 'to' => '/kds/open', 'external' => true, 'permission' => 'order.read'],
                    ['label' => 'Siap Diantar', 'icon' => 'receipt', 'to' => '/service', 'external' => true, 'permission' => 'order.read'],
                    ['label' => 'Waiter (handheld)', 'icon' => 'users', 'to' => '/waiter/open', 'external' => true, 'permission' => 'order.create'],
                    ['label' => 'Denah Meja', 'icon' => 'branch', 'to' => '/admin/floor-plan', 'external' => true, 'permission' => 'order.read'],
                ],
            ],
            [
                'key' => 'pelanggan-pesanan',
                'label' => 'Pesanan Pelanggan',
                'items' => [
                    ['label' => 'QR & Online Order', 'icon' => 'pos', 'to' => '/admin/channels', 'permission' => 'order.read'],
                    ['label' => 'Reservasi', 'icon' => 'receipt', 'to' => '/admin/reservations', 'permission' => 'reservation.manage'],
                    ['label' => 'Waiting List', 'icon' => 'users', 'to' => '/admin/waiting-list', 'permission' => 'reservation.manage'],
                ],
            ],
            [
                'key' => 'katalog',
                'label' => 'Katalog & Harga',
                'items' => [
                    ['label' => 'Menu & Foto', 'icon' => 'menu', 'to' => '/admin/menu', 'permission' => 'menu.read'],
                    ['label' => 'Promo & Voucher', 'icon' => 'receipt', 'to' => '/admin/promos', 'permission' => 'promo.manage'],
                    ['label' => 'Meja & Area', 'icon' => 'branch', 'to' => '/admin/tables', 'permission' => 'menu.manage'],
                ],
            ],
            [
                'key' => 'inventory',
                'label' => 'Inventory & Biaya',
                'items' => [
                    [
                        'label' => 'Inventory',
                        'icon' => 'inventory',
                        'to' => '/admin/inventory',
                        'permission' => 'stock.read',
                        'children' => [
                            ['label' => 'Bahan baku', 'to' => '/admin/inventory', 'permission' => 'stock.read', 'end' => true],
                            ['label' => 'Stok gudang', 'to' => '/admin/inventory/stock', 'permission' => 'stock.read'],
                            ['label' => 'Mutasi stok', 'to' => '/admin/inventory/mutations', 'permission' => 'stock.read'],
                            ['label' => 'Resep & HPP', 'to' => '/admin/inventory/recipes', 'permission' => 'menu.read'],
                            ['label' => 'Opname', 'to' => '/admin/inventory/opname', 'permission' => 'stock.opname'],
                            ['label' => 'Makan karyawan', 'to' => '/admin/inventory/staff-meal', 'permission' => 'stock.waste'],
                            ['label' => 'Laporan inventory', 'to' => '/admin/inventory/reports', 'permission' => 'report.inventory'],
                        ],
                    ],
                    [
                        'label' => 'Purchasing & Transfer',
                        'icon' => 'supplier',
                        'to' => '/admin/inventory/suppliers',
                        'permission' => 'po.create',
                        'children' => [
                            ['label' => 'Supplier', 'to' => '/admin/inventory/suppliers', 'permission' => 'supplier.manage', 'end' => true],
                            ['label' => 'Purchase order', 'to' => '/admin/inventory/purchase', 'permission' => 'po.create', 'end' => true],
                            ['label' => 'Penerimaan (GRN)', 'to' => '/admin/inventory/purchase/receipts', 'permission' => 'grn.create'],
                            ['label' => 'Transfer cabang', 'to' => '/admin/inventory/transfer', 'permission' => 'stock.transfer'],
                        ],
                    ],
                ],
            ],
            [
                'key' => 'pelanggan',
                'label' => 'Pelanggan & Loyalty',
                'items' => [
                    ['label' => 'Pelanggan', 'icon' => 'users', 'to' => '/admin/customers', 'permission' => 'customer.manage'],
                ],
            ],
            [
                'key' => 'tim',
                'label' => 'Tim & Performa',
                'items' => [
                    ['label' => 'Pengguna', 'icon' => 'users', 'to' => '/admin/users', 'permission' => 'user.manage'],
                    ['label' => 'Akses & Role', 'icon' => 'users', 'to' => '/admin/rbac/users', 'permission' => 'user.manage'],
                    ['label' => 'Absensi', 'icon' => 'check', 'to' => '/admin/attendance', 'permission' => 'attendance.manage'],
                ],
            ],
            [
                'key' => 'laporan',
                'label' => 'Laporan',
                'items' => [
                    ['label' => 'Laporan & Performa', 'icon' => 'report', 'to' => '/admin/reports', 'permission' => 'report.sales'],
                    ['label' => 'Laporan Inventory', 'icon' => 'inventory', 'to' => '/admin/inventory/reports', 'permission' => 'report.inventory'],
                ],
            ],
            [
                'key' => 'pengaturan',
                'label' => 'Pengaturan',
                'items' => [
                    ['label' => 'Cabang & Pajak', 'icon' => 'branch', 'to' => '/admin/branches', 'permission' => 'branch.manage'],
                    ['label' => 'Harga & Pajak', 'icon' => 'settings', 'to' => '/admin/settings', 'permission' => 'settings.manage'],
                    ['label' => 'Keamanan', 'icon' => 'settings', 'to' => '/admin/security', 'permission' => 'settings.manage'],
                    ['label' => 'Perangkat POS', 'icon' => 'pos', 'to' => '/admin/devices', 'permission' => 'settings.manage'],
                    ['label' => 'Monitoring', 'icon' => 'alert', 'to' => '/admin/monitoring', 'permission' => 'settings.manage'],
                    ['label' => 'Sinkronisasi', 'icon' => 'settings', 'to' => '/admin/sync', 'permission' => 'settings.manage'],
                    ['label' => 'Recycle Bin', 'icon' => 'inventory', 'to' => '/admin/menu/trash', 'permission' => 'menu.manage'],
                ],
            ],
        ];
    }
}
