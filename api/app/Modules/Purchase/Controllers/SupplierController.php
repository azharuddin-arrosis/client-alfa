<?php

namespace App\Modules\Purchase\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Purchase\Models\Supplier;
use App\Modules\Purchase\Resources\SupplierResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SupplierController extends Controller
{
    public function index(Request $request)
    {
        $this->authorizeManage($request);

        $branchIds = BranchScope::allowedBranchIds($request->user());

        $suppliers = Supplier::query()
            ->when($branchIds !== null, fn ($query) => $query->where(
                fn ($inner) => $inner->whereNull('branch_id')->orWhereIn('branch_id', $branchIds)
            ))
            ->when($request->integer('branch_id'), fn ($query, $id) => $query->where('branch_id', $id))
            ->when($request->has('is_active'), fn ($query) => $query->where('is_active', $request->boolean('is_active')))
            ->when($request->string('q')->toString(), fn ($query, $q) => $query->where(
                fn ($inner) => $inner->whereLike('name', "%{$q}%", caseSensitive: false)
                    ->orWhereLike('code', "%{$q}%", caseSensitive: false)
            ))
            ->orderBy('name')
            ->paginate(min(100, max(1, $request->integer('per_page', 10))));

        return SupplierResource::collection($suppliers);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizeManage($request);

        $data = $this->validated($request);
        $this->ensureBranch($request, $data['branch_id'] ?? null);

        $supplier = Supplier::create($data);

        return (new SupplierResource($supplier))->response()->setStatusCode(201);
    }

    public function update(Request $request, Supplier $supplier): SupplierResource
    {
        $this->authorizeManage($request);
        $this->ensureBranch($request, $supplier->branch_id);

        $data = $this->validated($request, $supplier);
        $this->ensureBranch($request, $data['branch_id'] ?? null);

        $supplier->update($data);

        return new SupplierResource($supplier);
    }

    public function destroy(Request $request, Supplier $supplier): JsonResponse
    {
        $this->authorizeManage($request);
        $this->ensureBranch($request, $supplier->branch_id);

        if ($supplier->purchaseOrders()->exists()) {
            throw ValidationException::withMessages([
                'supplier' => ['Supplier sudah dipakai PO; nonaktifkan saja.'],
            ]);
        }

        $supplier->delete();

        return response()->json(['message' => 'Supplier dihapus.']);
    }

    private function authorizeManage(Request $request): void
    {
        abort_unless($request->user()->can('supplier.manage'), 403);
    }

    private function ensureBranch(Request $request, ?int $branchId): void
    {
        if ($branchId !== null && ! BranchScope::canAccessBranch($request->user(), $branchId)) {
            abort(403, 'Tidak boleh mengakses supplier cabang lain.');
        }
    }

    private function validated(Request $request, ?Supplier $supplier = null): array
    {
        $branchId = $request->input('branch_id');

        return $request->validate([
            'code' => [
                'required', 'string', 'max:30',
                Rule::unique('suppliers', 'code')
                    ->where(fn ($query) => $branchId === null
                        ? $query->whereNull('branch_id')
                        : $query->where('branch_id', $branchId))
                    ->ignore($supplier?->id),
            ],
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['required', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:120'],
            'address' => ['nullable', 'string', 'max:255'],
            'payment_term_days' => ['sometimes', 'integer', 'min:0', 'max:365'],
            'is_active' => ['sometimes', 'boolean'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
        ]);
    }
}
