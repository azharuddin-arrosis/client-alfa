<?php

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Branch\Models\Branch;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserBranchController extends Controller
{
    public function index(Request $request, User $user): JsonResponse
    {
        abort_unless($request->user()->can('user.manage'), 403);

        $assigned = $user->branches()->get()->map(fn (Branch $branch) => [
            'id' => $branch->id,
            'code' => $branch->code,
            'name' => $branch->name,
            'is_default' => (bool) $branch->pivot->is_default,
        ]);

        return response()->json([
            'data' => [
                'user_id' => $user->id,
                'branches' => $assigned,
            ],
        ]);
    }

    /**
     * Ganti penugasan cabang untuk user (multi-cabang).
     */
    public function update(Request $request, User $user): JsonResponse
    {
        abort_unless($request->user()->can('user.manage'), 403);

        $data = $request->validate([
            'branch_ids' => ['present', 'array'],
            'branch_ids.*' => ['integer', 'exists:branches,id'],
            'default_branch_id' => ['nullable', 'integer', 'exists:branches,id'],
        ]);

        $sync = collect($data['branch_ids'])
            ->mapWithKeys(fn ($id) => [
                (int) $id => ['is_default' => (int) $id === (int) ($data['default_branch_id'] ?? -1)],
            ])
            ->all();

        $user->branches()->sync($sync);

        if ($data['default_branch_id'] ?? null) {
            $user->forceFill(['branch_id' => $data['default_branch_id']])->save();
        }

        return $this->index($request, $user->fresh());
    }
}
