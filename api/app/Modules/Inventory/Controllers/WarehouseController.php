<?php

namespace App\Modules\Inventory\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Support\BranchScope;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Resources\WarehouseResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class WarehouseController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user()->can('stock.read'), 403);

        $warehouses = Warehouse::query()
            ->with('branch')
            ->when($request->integer('branch_id'), fn ($query, $id) => $query->where('branch_id', $id))
            ->when($request->has('is_active'), fn ($query) => $query->where('is_active', $request->boolean('is_active')))
            ->orderBy('name')
            ->get();

        return WarehouseResource::collection($warehouses);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('stock.adjust'), 403);

        $data = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'code' => ['required', 'string', 'max:30', Rule::unique('warehouses', 'code')->where('branch_id', $request->integer('branch_id'))],
            'name' => ['required', 'string', 'max:100'],
            'type' => ['required', Rule::in(['central', 'branch', 'kitchen'])],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        abort_unless(
            BranchScope::canAccessBranch($request->user(), $data['branch_id']),
            403,
            'Tidak boleh menambah gudang di cabang lain.',
        );

        $warehouse = Warehouse::create($data);

        return (new WarehouseResource($warehouse->load('branch')))
            ->response()
            ->setStatusCode(201);
    }
}
