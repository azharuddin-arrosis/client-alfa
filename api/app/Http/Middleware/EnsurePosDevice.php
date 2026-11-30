<?php

namespace App\Http\Middleware;

use App\Modules\Pos\Models\PosDevice;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Autentikasi perangkat POS lewat header `X-Pos-Device`.
 * Perangkat terikat ke satu cabang; hanya dipakai untuk membuka/menyerahkan shift.
 */
class EnsurePosDevice
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = (string) $request->header('X-Pos-Device', '');

        if ($token === '') {
            return response()->json(['message' => 'Perangkat POS belum diaktivasi.'], 401);
        }

        $device = PosDevice::query()
            ->where('token_hash', hash('sha256', $token))
            ->where('is_active', true)
            ->first();

        if (! $device) {
            return response()->json(['message' => 'Token perangkat tidak valid.'], 401);
        }

        $device->forceFill(['last_seen_at' => now()])->saveQuietly();
        $request->attributes->set('pos_device', $device);

        return $next($request);
    }
}
