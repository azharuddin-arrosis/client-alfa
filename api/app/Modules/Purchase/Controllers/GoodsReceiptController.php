<?php

namespace App\Modules\Purchase\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchase\Models\GoodsReceipt;
use App\Modules\Purchase\Models\PurchaseOrder;
use App\Modules\Purchase\Resources\GoodsReceiptResource;
use App\Modules\Purchase\Services\GoodsReceiptService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class GoodsReceiptController extends Controller
{
    public function __construct(private readonly GoodsReceiptService $receipts)
    {
    }

    public function index(Request $request)
    {
        abort_unless($request->user()->can('grn.create'), 403);

        $perPage = min(100, max(1, $request->integer('per_page', 10)));

        $receipts = GoodsReceipt::query()
            ->with('supplier', 'warehouse', 'items.item')
            ->when($request->string('type')->toString(), fn ($query, $type) => $query->where('type', $type))
            ->when($request->integer('warehouse_id'), fn ($query, $id) => $query->where('warehouse_id', $id))
            ->when($request->integer('supplier_id'), fn ($query, $id) => $query->where('supplier_id', $id))
            ->when($request->string('q')->toString(), fn ($query, $q) => $query->where(
                fn ($inner) => $inner->whereLike('code', "%{$q}%", caseSensitive: false)
                    ->orWhereHas('supplier', fn ($supplier) => $supplier->whereLike('name', "%{$q}%", caseSensitive: false))
            ))
            ->orderByDesc('received_at')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        return response()->json([
            'data' => GoodsReceiptResource::collection($receipts->items())->resolve(),
            'meta' => [
                'current_page' => $receipts->currentPage(),
                'per_page' => $receipts->perPage(),
                'last_page' => $receipts->lastPage(),
                'total' => $receipts->total(),
            ],
        ]);
    }

    public function show(Request $request, GoodsReceipt $goodsReceipt): GoodsReceiptResource
    {
        abort_unless($request->user()->can('grn.create'), 403);

        return new GoodsReceiptResource($goodsReceipt->load('items.item', 'supplier', 'warehouse'));
    }

    /**
     * Buat GRN dari PO atau DSD (Direct Store Delivery).
     */
    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('grn.create'), 403);

        $data = $request->validate([
            'type' => ['required', 'in:po,dsd'],
            'purchase_order_id' => ['nullable', 'integer', 'exists:purchase_orders,id'],
            'supplier_id' => ['nullable', 'integer', 'exists:suppliers,id'],
            'warehouse_id' => ['required', 'integer', 'exists:warehouses,id'],
            'received_at' => ['nullable', 'date'],
            'note' => ['nullable', 'string', 'max:255'],
            'photo_path' => ['nullable', 'string', 'max:255'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.inventory_item_id' => ['required', 'integer', 'exists:inventory_items,id'],
            'items.*.qty' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_cost' => ['required', 'integer', 'min:0'],
            'items.*.expiry_date' => ['nullable', 'date'],
        ]);

        $warehouse = Warehouse::findOrFail($data['warehouse_id']);

        if (! BranchScope::canAccessBranch($request->user(), $warehouse->branch_id)) {
            abort(403, 'Tidak boleh menerima barang di gudang cabang lain.');
        }

        $order = null;

        if ($data['type'] === 'po') {
            if (empty($data['purchase_order_id'])) {
                throw ValidationException::withMessages([
                    'purchase_order_id' => ['GRN tipe PO wajib memilih PO.'],
                ]);
            }

            $order = PurchaseOrder::findOrFail($data['purchase_order_id']);

            if ($warehouse->branch_id !== $order->branch_id) {
                throw ValidationException::withMessages([
                    'warehouse_id' => ['Gudang harus berada di cabang PO.'],
                ]);
            }

            if (! in_array($order->status, ['approved', 'submitted'], true)) {
                throw ValidationException::withMessages([
                    'purchase_order_id' => ['PO belum disetujui atau sudah diterima.'],
                ]);
            }

            $this->assertLinesMatchOrder($order, $data['items']);
            $data['supplier_id'] = $data['supplier_id'] ?? $order->supplier_id;
        }

        if ($data['type'] === 'dsd' && empty($data['supplier_id'])) {
            throw ValidationException::withMessages([
                'supplier_id' => ['GRN tipe DSD wajib memilih supplier.'],
            ]);
        }

        $receipt = $this->receipts->receive($request->user(), [
            'branch_id' => $warehouse->branch_id,
            'warehouse_id' => $warehouse->id,
            'supplier_id' => $data['supplier_id'] ?? null,
            'type' => $data['type'],
            'purchase_order_id' => $order?->id,
            'received_at' => $data['received_at'] ?? now()->toIso8601String(),
            'note' => $data['note'] ?? null,
            'photo_path' => $data['photo_path'] ?? null,
            'items' => $data['items'],
        ]);

        if ($order) {
            $this->receipts->applyToPurchaseOrder($order, $data['items']);
        }

        return (new GoodsReceiptResource($receipt->load('items.item', 'supplier', 'warehouse')))
            ->response()
            ->setStatusCode(201);
    }

    /** @param  list<array{inventory_item_id:int, qty:numeric}>  $lines */
    private function assertLinesMatchOrder(PurchaseOrder $order, array $lines): void
    {
        $order->load('items.item');

        foreach ($lines as $line) {
            $orderItem = $order->items->firstWhere('inventory_item_id', $line['inventory_item_id']);

            if (! $orderItem) {
                throw ValidationException::withMessages([
                    'items' => ['Item tidak termasuk dalam PO ini.'],
                ]);
            }

            $remaining = (float) $orderItem->qty - (float) $orderItem->received_qty;

            if ((float) $line['qty'] > $remaining + 0.0001) {
                throw ValidationException::withMessages([
                    'items' => ["Qty diterima melebihi sisa PO untuk {$orderItem->item?->name}."],
                ]);
            }
        }
    }
}
