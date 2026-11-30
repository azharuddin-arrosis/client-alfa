<?php

namespace App\Modules\Purchase\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchase\Models\PurchaseOrder;
use App\Modules\Purchase\Resources\PurchaseOrderResource;
use App\Modules\Purchase\Services\GoodsReceiptService;
use App\Modules\Purchase\Services\PurchaseOrderService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class PurchaseOrderController extends Controller
{
    public function __construct(
        private readonly PurchaseOrderService $orders,
        private readonly GoodsReceiptService $receipts,
    ) {
    }

    public function index(Request $request)
    {
        abort_unless($request->user()->can('po.create'), 403);

        $perPage = min(100, max(1, $request->integer('per_page', 10)));

        $orders = PurchaseOrder::query()
            ->with('supplier', 'branch')
            ->withCount('items')
            ->when($request->string('status')->toString(), fn ($query, $status) => $query->where('status', $status))
            ->when($request->integer('supplier_id'), fn ($query, $id) => $query->where('supplier_id', $id))
            ->when($request->integer('branch_id'), fn ($query, $id) => $query->where('branch_id', $id))
            ->when($request->string('q')->toString(), fn ($query, $q) => $query->where(
                fn ($inner) => $inner->whereLike('code', "%{$q}%", caseSensitive: false)
                    ->orWhereHas('supplier', fn ($supplier) => $supplier->whereLike('name', "%{$q}%", caseSensitive: false))
            ))
            ->orderByDesc('order_date')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        return response()->json([
            'data' => PurchaseOrderResource::collection($orders->items())->resolve(),
            'meta' => [
                'current_page' => $orders->currentPage(),
                'per_page' => $orders->perPage(),
                'last_page' => $orders->lastPage(),
                'total' => $orders->total(),
            ],
        ]);
    }

    public function show(Request $request, PurchaseOrder $purchaseOrder): PurchaseOrderResource
    {
        abort_unless($request->user()->can('po.create'), 403);

        return new PurchaseOrderResource(
            $purchaseOrder->load('items.item', 'supplier', 'branch', 'receipts')
        );
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('po.create'), 403);

        $data = $this->validated($request);
        $branchId = (int) ($data['branch_id'] ?? $request->user()->branch_id);
        $this->ensureBranch($request, $branchId);
        $data['branch_id'] = $branchId;

        $order = $this->orders->create($request->user(), $data);

        return (new PurchaseOrderResource($order))->response()->setStatusCode(201);
    }

    public function update(Request $request, PurchaseOrder $purchaseOrder): PurchaseOrderResource
    {
        abort_unless($request->user()->can('po.create'), 403);

        $data = $this->validated($request);
        unset($data['branch_id']);

        return new PurchaseOrderResource($this->orders->update($purchaseOrder, $data));
    }

    public function submit(Request $request, PurchaseOrder $purchaseOrder): PurchaseOrderResource
    {
        abort_unless($request->user()->can('po.create'), 403);

        return new PurchaseOrderResource(
            $this->orders->submit($purchaseOrder)->load('items.item', 'supplier')
        );
    }

    public function approve(Request $request, PurchaseOrder $purchaseOrder): PurchaseOrderResource
    {
        abort_unless($request->user()->can('po.approve'), 403);

        return new PurchaseOrderResource(
            $this->orders->approve($request->user(), $purchaseOrder)->load('items.item', 'supplier')
        );
    }

    public function cancel(Request $request, PurchaseOrder $purchaseOrder): PurchaseOrderResource
    {
        abort_unless($request->user()->can('po.create'), 403);

        return new PurchaseOrderResource($this->orders->cancel($purchaseOrder)->load('items.item', 'supplier'));
    }

    /**
     * Terima PO: buat GRN dan tambah stok lewat StockService.
     */
    public function receive(Request $request, PurchaseOrder $purchaseOrder): PurchaseOrderResource
    {
        abort_unless($request->user()->can('grn.create'), 403);

        $data = $request->validate([
            'warehouse_id' => ['required', 'integer', 'exists:warehouses,id'],
            'received_at' => ['nullable', 'date'],
            'note' => ['nullable', 'string', 'max:255'],
            'photo_path' => ['nullable', 'string', 'max:255'],
            'items' => ['sometimes', 'array'],
            'items.*.inventory_item_id' => ['required', 'integer', 'exists:inventory_items,id'],
            'items.*.qty' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_cost' => ['nullable', 'integer', 'min:0'],
            'items.*.expiry_date' => ['nullable', 'date'],
        ]);

        if (! in_array($purchaseOrder->status, ['approved', 'submitted'], true)) {
            throw ValidationException::withMessages([
                'status' => ['PO harus disetujui sebelum diterima.'],
            ]);
        }

        $warehouse = Warehouse::findOrFail($data['warehouse_id']);

        if ($warehouse->branch_id !== $purchaseOrder->branch_id) {
            throw ValidationException::withMessages([
                'warehouse_id' => ['Gudang harus berada di cabang PO.'],
            ]);
        }

        $purchaseOrder->load('items.item');
        $lines = $data['items'] ?? $purchaseOrder->items
            ->filter(fn ($item) => (float) $item->received_qty + 0.0001 < (float) $item->qty)
            ->map(fn ($item) => [
                'inventory_item_id' => $item->inventory_item_id,
                'qty' => (float) $item->qty - (float) $item->received_qty,
            ])
            ->values()
            ->all();

        if ($lines === []) {
            throw ValidationException::withMessages([
                'items' => ['Semua item PO sudah diterima.'],
            ]);
        }

        $receiptLines = [];

        foreach ($lines as $line) {
            $orderItem = $purchaseOrder->items->firstWhere('inventory_item_id', $line['inventory_item_id']);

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

            $receiptLines[] = [
                'inventory_item_id' => $line['inventory_item_id'],
                'qty' => $line['qty'],
                'unit_cost' => (int) ($line['unit_cost'] ?? $orderItem->unit_price),
                'expiry_date' => $line['expiry_date'] ?? null,
            ];
        }

        $this->receipts->receive($request->user(), [
            'branch_id' => $purchaseOrder->branch_id,
            'warehouse_id' => $warehouse->id,
            'supplier_id' => $purchaseOrder->supplier_id,
            'type' => 'po',
            'purchase_order_id' => $purchaseOrder->id,
            'received_at' => $data['received_at'] ?? now()->toIso8601String(),
            'note' => $data['note'] ?? null,
            'photo_path' => $data['photo_path'] ?? null,
            'items' => $receiptLines,
        ]);

        $this->receipts->applyToPurchaseOrder($purchaseOrder, $receiptLines);

        return new PurchaseOrderResource(
            $purchaseOrder->fresh()->load('items.item', 'supplier', 'branch')
        );
    }

    private function ensureBranch(Request $request, int $branchId): void
    {
        if (! BranchScope::canAccessBranch($request->user(), $branchId)) {
            abort(403, 'Tidak boleh membuat PO untuk cabang lain.');
        }
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'branch_id' => ['sometimes', 'integer', 'exists:branches,id'],
            'supplier_id' => ['required', 'integer', 'exists:suppliers,id'],
            'order_date' => ['required', 'date'],
            'expected_date' => ['nullable', 'date', 'after_or_equal:order_date'],
            'tax_total' => ['sometimes', 'integer', 'min:0'],
            'note' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.inventory_item_id' => ['required', 'integer', 'exists:inventory_items,id'],
            'items.*.qty' => ['required', 'numeric', 'gt:0'],
            'items.*.uom' => ['required', 'string', 'max:10'],
            'items.*.unit_price' => ['required', 'integer', 'min:0'],
        ]);
    }
}
