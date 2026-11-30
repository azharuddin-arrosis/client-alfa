<?php

namespace App\Modules\Crm\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Crm\Services\SettingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SettingController extends Controller
{
    public function __construct(private readonly SettingService $settings)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizePermission($request, 'settings.manage');

        $branchId = $request->filled('branch_id') ? $request->integer('branch_id') : null;

        return response()->json($this->settings->all($branchId));
    }

    public function update(Request $request): JsonResponse
    {
        $this->authorizePermission($request, 'settings.manage');

        $branchId = $request->filled('branch_id') ? $request->integer('branch_id') : null;

        // Body kontrak: map flat { "loyalty.earn_per_rupiah": 2, ... }.
        $payload = $request->except(['branch_id']);

        abort_if(empty($payload), 422, 'Tidak ada setting yang dikirim.');

        foreach ($payload as $key => $value) {
            abort_unless(is_string($key) && str_contains($key, '.'), 422, "Key setting tidak valid: {$key}");
            $this->settings->set($key, $value, $request->user(), $branchId);
        }

        return response()->json($this->settings->all($branchId));
    }

    private function authorizePermission(Request $request, string $permission): void
    {
        abort_unless($request->user()?->can($permission), 403, 'Tidak punya izin.');
    }
}
