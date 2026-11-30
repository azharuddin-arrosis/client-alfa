<?php

namespace App\Modules\Transfer\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Transfer\Models\StockTransfer;
use App\Modules\Transfer\Resources\StockTransferResource;
use App\Modules\Transfer\Services\TransferService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TransferController extends Controller
{
    public function __construct(private readonly TransferService $transfers)
    {
    }

    public function index(Request $request)
    {
        abort_unless($request->user()->can('stock.transfer'), 403);

        $branchIds = BranchScope::allowedBranchIds($request->user());

        $transfers = StockTransfer::query()
            ->with('items.item', 'fromBranch', 'toBranch')
            ->when($branchIds !== null, fn ($query) => $query->where(
                fn ($inner) => $inner->whereIn('from_branch_id', $branchIds)
                    ->orWhereIn('to_branch_id', $branchIds)
            ))
            ->when($request->string('status')->toString(), fn ($query, $status) => $query->where('status', $status))
            ->when($request->string('q')->toString(), fn ($query, $q) => $query->whereLike('code', "%{$q}%", caseSensitive: false))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(100)
            ->get();

        return StockTransferResource::collection($transfers);
    }

    public function show(Request $request, StockTransfer $transfer): StockTransferResource
    {
        abort_unless($request->user()->can('stock.transfer'), 403);
        $this->ensureAccess($request, $transfer);

        return new StockTransferResource(
            $transfer->load('items.item', 'fromBranch', 'toBranch')
        );
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('stock.transfer'), 403);

        $data = $request->validate([
            'from_branch_id' => ['required', 'integer', 'exists:branches,id'],
            'to_branch_id' => ['required', 'integer', 'exists:branches,id', 'different:from_branch_id'],
            'note' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.inventory_item_id' => ['required', 'integer', 'exists:inventory_items,id'],
            'items.*.qty' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_cost' => ['nullable', 'integer', 'min:0'],
        ]);

        if (! BranchScope::canAccessBranch($request->user(), $data['from_branch_id'])) {
            abort(403, 'Tidak boleh mengirim stok dari cabang lain.');
        }

        $transfer = $this->transfers->create($request->user(), $data);

        return (new StockTransferResource($transfer))->response()->setStatusCode(201);
    }

    public function submit(Request $request, StockTransfer $transfer): StockTransferResource
    {
        abort_unless($request->user()->can('stock.transfer'), 403);
        $this->ensureAccess($request, $transfer);

        $data = $request->validate([
            'warehouse_id' => ['required', 'integer', 'exists:warehouses,id'],
        ]);

        $warehouse = $this->warehouseFor($data['warehouse_id'], $transfer->from_branch_id);

        return new StockTransferResource(
            $this->transfers->submit($transfer, $warehouse)->load('items.item', 'fromBranch', 'toBranch')
        );
    }

    public function send(Request $request, StockTransfer $transfer): StockTransferResource
    {
        abort_unless($request->user()->can('stock.transfer'), 403);
        $this->ensureAccess($request, $transfer);

        $data = $request->validate([
            'warehouse_id' => ['required', 'integer', 'exists:warehouses,id'],
        ]);

        $warehouse = $this->warehouseFor($data['warehouse_id'], $transfer->from_branch_id);

        return new StockTransferResource(
            $this->transfers->send($request->user(), $transfer, $warehouse)
        );
    }

    public function receive(Request $request, StockTransfer $transfer): StockTransferResource
    {
        abort_unless($request->user()->can('stock.transfer'), 403);
        $this->ensureAccess($request, $transfer);

        $data = $request->validate([
            'warehouse_id' => ['required', 'integer', 'exists:warehouses,id'],
            'items' => ['sometimes', 'array'],
            'items.*.stock_transfer_item_id' => ['required', 'integer', 'exists:stock_transfer_items,id'],
            'items.*.received_qty' => ['required', 'numeric', 'gte:0'],
        ]);

        $warehouse = $this->warehouseFor($data['warehouse_id'], $transfer->to_branch_id);

        return new StockTransferResource(
            $this->transfers->receive($request->user(), $transfer, $warehouse, $data['items'] ?? [])
        );
    }

    public function cancel(Request $request, StockTransfer $transfer): StockTransferResource
    {
        abort_unless($request->user()->can('stock.transfer'), 403);
        $this->ensureAccess($request, $transfer);

        return new StockTransferResource(
            $this->transfers->cancel($transfer)->load('items.item', 'fromBranch', 'toBranch')
        );
    }

    private function warehouseFor(int $warehouseId, int $branchId): Warehouse
    {
        $warehouse = Warehouse::findOrFail($warehouseId);

        abort_if($warehouse->branch_id !== $branchId, 422, 'Gudang tidak sesuai cabang transfer.');

        return $warehouse;
    }

    private function ensureAccess(Request $request, StockTransfer $transfer): void
    {
        $user = $request->user();

        abort_unless(
            BranchScope::canAccessBranch($user, $transfer->from_branch_id)
                || BranchScope::canAccessBranch($user, $transfer->to_branch_id),
            403,
            'Tidak boleh mengakses transfer cabang lain.',
        );
    }
}
