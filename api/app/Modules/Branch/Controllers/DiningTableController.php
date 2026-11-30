<?php

namespace App\Modules\Branch\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Models\DiningTable;
use App\Modules\Branch\Support\BranchScope;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DiningTableController extends Controller
{
    public function index(Request $request, Branch $branch)
    {
        abort_unless(BranchScope::canAccessBranch($request->user(), $branch->id), 403);

        $tables = $branch->diningTables()
            ->orderBy('area')
            ->orderBy('code')
            ->get()
            ->map(fn (DiningTable $table) => [
                'id' => $table->id,
                'branch_id' => $table->branch_id,
                'code' => $table->code,
                'capacity' => $table->capacity,
                'area' => $table->area,
                'is_active' => $table->is_active,
            ]);

        return response()->json(['data' => $tables]);
    }

    public function store(Request $request, Branch $branch): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);
        abort_unless(BranchScope::canAccessBranch($request->user(), $branch->id), 403);

        $data = $request->validate([
            'code' => ['required', 'string', 'max:20', Rule::unique('dining_tables', 'code')->where('branch_id', $branch->id)],
            'capacity' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'area' => ['nullable', 'string', 'max:40'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $table = $branch->diningTables()->create($data);

        return response()->json(['data' => $table], 201);
    }

    public function update(Request $request, DiningTable $table): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);
        abort_unless(BranchScope::canAccessBranch($request->user(), $table->branch_id), 403);

        $data = $request->validate([
            'code' => ['sometimes', 'string', 'max:20', Rule::unique('dining_tables', 'code')->where('branch_id', $table->branch_id)->ignore($table->id)],
            'capacity' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'area' => ['nullable', 'string', 'max:40'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $table->update($data);

        return response()->json(['data' => $table]);
    }

    public function destroy(Request $request, DiningTable $table): JsonResponse
    {
        abort_unless($request->user()->can('menu.manage'), 403);

        $table->delete();

        return response()->json(null, 204);
    }
}
