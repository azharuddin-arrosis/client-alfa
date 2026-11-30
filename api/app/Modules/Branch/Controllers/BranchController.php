<?php

namespace App\Modules\Branch\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Resources\BranchResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class BranchController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Branch::class);

        return BranchResource::collection(
            Branch::query()->orderByDesc('created_at')->orderByDesc('id')->get()
        );
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('branch.manage'), 403);

        $branch = Branch::create($this->validated($request));

        return (new BranchResource($branch))->response()->setStatusCode(201);
    }

    public function update(Request $request, Branch $branch): BranchResource
    {
        abort_unless($request->user()->can('branch.manage'), 403);

        $branch->update($this->validated($request, $branch));

        return new BranchResource($branch);
    }

    private function validated(Request $request, ?Branch $branch = null): array
    {
        return $request->validate([
            'code' => ['required', 'string', 'max:20', Rule::unique('branches', 'code')->ignore($branch?->id)],
            'name' => ['required', 'string', 'max:100'],
            'area' => ['nullable', 'string', 'max:80'],
            'timezone' => ['sometimes', 'string', 'max:64'],
            'is_active' => ['sometimes', 'boolean'],
        ]);
    }
}
