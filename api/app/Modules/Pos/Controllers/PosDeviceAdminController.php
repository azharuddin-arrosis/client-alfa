<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Pos\Models\PosDevice;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class PosDeviceAdminController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('settings.manage'), 403);

        $devices = PosDevice::query()
            ->with('branch:id,code,name')
            ->when($request->integer('branch_id'), fn ($query, $id) => $query->where('branch_id', $id))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get()
            ->map(fn (PosDevice $device) => $this->payload($device));

        return response()->json(['data' => $devices]);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('settings.manage'), 403);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'mode' => ['required', 'in:pos,waiter,kds'],
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
        ]);

        $device = PosDevice::create([
            'name' => $data['name'],
            'mode' => $data['mode'],
            'branch_id' => $data['branch_id'],
            'code' => $this->generateCode(),
            'is_active' => true,
        ]);

        return response()->json(['data' => $this->payload($device->load('branch'))], 201);
    }

    public function update(Request $request, PosDevice $posDevice): JsonResponse
    {
        abort_unless($request->user()->can('settings.manage'), 403);

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:80'],
            'mode' => ['sometimes', 'in:pos,waiter,kds'],
            'branch_id' => ['sometimes', 'integer', 'exists:branches,id'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $posDevice->update($data);

        return response()->json(['data' => $this->payload($posDevice->fresh()->load('branch'))]);
    }

    /** Buat kode aktivasi baru (token lama otomatis tidak berlaku). */
    public function regenerate(Request $request, PosDevice $posDevice): JsonResponse
    {
        abort_unless($request->user()->can('settings.manage'), 403);

        $posDevice->update([
            'code' => $this->generateCode(),
            'token_hash' => null,
            'activated_at' => null,
        ]);

        return response()->json(['data' => $this->payload($posDevice->fresh()->load('branch'))]);
    }

    /** Cabut token perangkat (harus aktivasi ulang). */
    public function revoke(Request $request, PosDevice $posDevice): JsonResponse
    {
        abort_unless($request->user()->can('settings.manage'), 403);

        $posDevice->update(['token_hash' => null]);

        return response()->json(['data' => $this->payload($posDevice->fresh()->load('branch'))]);
    }

    public function destroy(Request $request, PosDevice $posDevice): JsonResponse
    {
        abort_unless($request->user()->can('settings.manage'), 403);

        $posDevice->delete();

        return response()->json(null, 204);
    }

    private function generateCode(): string
    {
        do {
            $code = 'AKTIF-'.Str::upper(Str::random(6));
        } while (PosDevice::where('code', $code)->exists());

        return $code;
    }

    /** @return array<string, mixed> */
    private function payload(PosDevice $device): array
    {
        return [
            'id' => $device->id,
            'name' => $device->name,
            'mode' => $device->mode,
            'code' => $device->code,
            'branch_id' => $device->branch_id,
            'branch' => $device->branch?->name,
            'branch_code' => $device->branch?->code,
            'is_active' => $device->is_active,
            'activated_at' => $device->activated_at?->toIso8601String(),
            'last_seen_at' => $device->last_seen_at?->toIso8601String(),
            'has_token' => $device->token_hash !== null,
        ];
    }
}
