<?php

namespace App\Modules\Crm\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Crm\Models\Customer;
use App\Modules\Crm\Resources\CustomerResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Schema;

class CustomerController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorizePermission($request, 'customer.manage');

        $customers = Customer::query()
            ->when($request->string('q')->toString(), function ($query, $term) {
                $query->where(function ($inner) use ($term) {
                    $inner->where('name', 'like', "%{$term}%")
                        ->orWhere('phone', 'like', "%{$term}%");
                });
            })
            ->when($request->has('is_active'), fn ($query) => $query->where('is_active', $request->boolean('is_active')))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate((int) $request->integer('per_page', 50));

        return CustomerResource::collection($customers);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizePermission($request, 'customer.manage');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['required', 'string', 'max:30', 'unique:customers,phone'],
            'email' => ['nullable', 'email', 'max:150'],
            'birth_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $customer = Customer::create($data);

        return (new CustomerResource($customer))->response()->setStatusCode(201);
    }

    public function show(Request $request, Customer $customer): CustomerResource
    {
        $this->authorizePermission($request, 'customer.manage');

        $customer->load('loyaltyLedger');

        [$customer->total_spend, $customer->visits] = $this->spendSummary($customer);

        return new CustomerResource($customer);
    }

    public function update(Request $request, Customer $customer): CustomerResource
    {
        $this->authorizePermission($request, 'customer.manage');

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'phone' => ['sometimes', 'string', 'max:30', 'unique:customers,phone,'.$customer->id],
            'email' => ['nullable', 'email', 'max:150'],
            'birth_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $customer->update($data);

        return new CustomerResource($customer);
    }

    private function authorizePermission(Request $request, string $permission): void
    {
        abort_unless($request->user()?->can($permission), 403, 'Tidak punya izin.');
    }

    /**
     * Total belanja & jumlah kunjungan bila kolom orders.customer_id sudah ada.
     *
     * @return array{0:int,1:int}
     */
    private function spendSummary(Customer $customer): array
    {
        if (! Schema::hasColumn('orders', 'customer_id')) {
            return [0, 0];
        }

        $row = \Illuminate\Support\Facades\DB::table('orders')
            ->where('customer_id', $customer->id)
            ->where('status', 'paid')
            ->selectRaw('COALESCE(SUM(grand_total), 0) as total_spend, COUNT(*) as visits')
            ->first();

        return [(int) $row->total_spend, (int) $row->visits];
    }
}
