<?php

namespace App\Modules\Crm\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Crm\Services\OtpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class OtpController extends Controller
{
    private const PURPOSES = ['refund', 'discount', 'reservation'];

    public function __construct(private readonly OtpService $otp)
    {
    }

    public function request(Request $request): JsonResponse
    {
        $this->authorizePermission($request, 'otp.request');

        $data = $request->validate([
            'purpose' => ['required', 'in:'.implode(',', self::PURPOSES)],
            'phone' => ['nullable', 'string', 'max:30'],
            'order_id' => ['nullable', 'integer', 'exists:orders,id'],
        ]);

        $result = $this->otp->request(
            $data['purpose'],
            $data['phone'] ?? null,
            $data['order_id'] ?? null,
            $request->user(),
        );

        return response()->json($result);
    }

    public function verify(Request $request): JsonResponse
    {
        $this->authorizePermission($request, 'otp.request');

        $data = $request->validate([
            'purpose' => ['required', 'in:'.implode(',', self::PURPOSES)],
            'code' => ['required', 'digits:6'],
            'order_id' => ['nullable', 'integer', 'exists:orders,id'],
        ]);

        $verified = $this->otp->verify(
            $data['purpose'],
            $data['code'],
            $data['order_id'] ?? null,
        );

        if (! $verified) {
            throw ValidationException::withMessages([
                'code' => 'Kode OTP salah, kedaluwarsa, atau sudah dipakai.',
            ]);
        }

        return response()->json(['verified' => true]);
    }

    private function authorizePermission(Request $request, string $permission): void
    {
        abort_unless($request->user()?->can($permission), 403, 'Tidak punya izin.');
    }
}
