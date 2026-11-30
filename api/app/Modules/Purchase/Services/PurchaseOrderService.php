<?php

namespace App\Modules\Purchase\Services;

use App\Models\User;
use App\Modules\Crm\Services\SettingService;
use App\Modules\Purchase\Models\PurchaseOrder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchaseOrderService
{
    public function __construct(private readonly SettingService $settings)
    {
    }

    /**
     * @param  array{
     *   branch_id:int, supplier_id:int, order_date:string, expected_date?:string|null,
     *   tax_total?:int, note?:string|null,
     *   items:list<array{inventory_item_id:int, qty:numeric, uom:string, unit_price:int}>
     * }  $data
     */
    public function create(User $user, array $data): PurchaseOrder
    {
        return DB::transaction(function () use ($user, $data) {
            $lines = $this->buildLines($data['items']);
            $tax = (int) ($data['tax_total'] ?? 0);

            $order = PurchaseOrder::create([
                'code' => $this->nextCode(),
                'branch_id' => $data['branch_id'],
                'supplier_id' => $data['supplier_id'],
                'status' => 'draft',
                'order_date' => $data['order_date'],
                'expected_date' => $data['expected_date'] ?? null,
                'subtotal' => $lines['subtotal'],
                'tax_total' => $tax,
                'total' => $lines['subtotal'] + $tax,
                'created_by' => $user->id,
                'note' => $data['note'] ?? null,
            ]);

            $order->items()->createMany($lines['rows']);

            return $order->load('items.item', 'supplier', 'branch');
        });
    }

    /**
     * Hanya PO berstatus draft yang boleh diubah.
     */
    public function update(PurchaseOrder $order, array $data): PurchaseOrder
    {
        if ($order->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Hanya PO draft yang dapat diubah.'],
            ]);
        }

        return DB::transaction(function () use ($order, $data) {
            $lines = $this->buildLines($data['items']);
            $tax = (int) ($data['tax_total'] ?? 0);

            $order->update([
                'supplier_id' => $data['supplier_id'],
                'order_date' => $data['order_date'],
                'expected_date' => $data['expected_date'] ?? null,
                'subtotal' => $lines['subtotal'],
                'tax_total' => $tax,
                'total' => $lines['subtotal'] + $tax,
                'note' => $data['note'] ?? null,
            ]);

            $order->items()->delete();
            $order->items()->createMany($lines['rows']);

            return $order->load('items.item', 'supplier', 'branch');
        });
    }

    public function submit(PurchaseOrder $order): PurchaseOrder
    {
        if ($order->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Hanya PO draft yang dapat diajukan.'],
            ]);
        }

        if ($order->items()->count() === 0) {
            throw ValidationException::withMessages([
                'items' => ['PO belum memiliki item.'],
            ]);
        }

        $order->status = 'submitted';
        $order->save();

        return $order;
    }

    /**
     * Approve PO. Di atas ambang nilai hanya owner / manager yang boleh.
     */
    public function approve(User $user, PurchaseOrder $order): PurchaseOrder
    {
        if (! in_array($order->status, ['submitted', 'draft'], true)) {
            throw ValidationException::withMessages([
                'status' => ['PO dengan status ini tidak dapat disetujui.'],
            ]);
        }

        $threshold = (int) $this->settings->get('po.approval_threshold', 5000000, $order->branch_id);

        if ($order->total > $threshold
            && ! $user->hasAnyRole(['owner', 'area_manager', 'branch_manager'])) {
            throw ValidationException::withMessages([
                'total' => ['PO di atas ambang '.number_format($threshold, 0, ',', '.').' hanya dapat disetujui manager/owner.'],
            ]);
        }

        $order->status = 'approved';
        $order->approved_by = $user->id;
        $order->save();

        return $order;
    }

    public function cancel(PurchaseOrder $order): PurchaseOrder
    {
        if (in_array($order->status, ['received', 'cancelled'], true)) {
            throw ValidationException::withMessages([
                'status' => ['PO yang sudah diterima/dibatalkan tidak dapat dibatalkan.'],
            ]);
        }

        $order->status = 'cancelled';
        $order->save();

        return $order;
    }

    /**
     * @param  list<array{inventory_item_id:int, qty:numeric, uom:string, unit_price:int}>  $items
     * @return array{subtotal:int, rows:list<array<string,mixed>>}
     */
    private function buildLines(array $items): array
    {
        if ($items === []) {
            throw ValidationException::withMessages([
                'items' => ['Minimal satu item harus diisi.'],
            ]);
        }

        $rows = [];
        $subtotal = 0;

        foreach ($items as $line) {
            $qty = (float) $line['qty'];
            $unitPrice = (int) $line['unit_price'];
            $lineTotal = (int) round($qty * $unitPrice);
            $subtotal += $lineTotal;

            $rows[] = [
                'inventory_item_id' => $line['inventory_item_id'],
                'qty' => $line['qty'],
                'uom' => $line['uom'],
                'unit_price' => $unitPrice,
                'line_total' => $lineTotal,
                'received_qty' => 0,
            ];
        }

        return ['subtotal' => $subtotal, 'rows' => $rows];
    }

    private function nextCode(): string
    {
        $prefix = 'PO-'.now()->format('Ymd').'-';
        $count = PurchaseOrder::withoutGlobalScopes()->where('code', 'like', $prefix.'%')->count();

        return $prefix.str_pad((string) ($count + 1), 4, '0', STR_PAD_LEFT);
    }
}
