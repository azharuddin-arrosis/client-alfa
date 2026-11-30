<?php

namespace App\Modules\Crm\Services;

use App\Models\User;
use App\Modules\Crm\Models\OtpCode;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class OtpService
{
    private const TTL_MINUTES = 5;

    /**
     * Buat OTP 6 digit, simpan hash, kirim via provider (default: log).
     *
     * @return array{expires_at:string,provider:string,debug_code?:string}
     */
    public function request(string $purpose, ?string $phone = null, ?int $orderId = null, ?User $user = null): array
    {
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $expiresAt = now()->addMinutes(self::TTL_MINUTES);

        OtpCode::create([
            'user_id' => $user?->id,
            'phone' => $phone,
            'code_hash' => Hash::make($code),
            'purpose' => $purpose,
            'order_id' => $orderId,
            'expires_at' => $expiresAt,
            'attempts' => 0,
        ]);

        $provider = (string) app(SettingService::class)->get('otp.provider', 'log');
        $this->deliver($provider, $purpose, $phone, $code, $expiresAt);

        $payload = [
            'expires_at' => $expiresAt->toIso8601String(),
            'provider' => $provider,
        ];

        // Kode hanya ditampilkan di environment lokal/testing, tidak di produksi.
        if (app()->environment(['local', 'testing'])) {
            $payload['debug_code'] = $code;
        }

        return $payload;
    }

    /**
     * Verifikasi OTP. Maks 5 percobaan, kode expired 5 menit, sekali pakai.
     */
    public function verify(string $purpose, string $code, ?int $orderId = null): bool
    {
        $otp = OtpCode::query()
            ->where('purpose', $purpose)
            ->whereNull('consumed_at')
            ->when($orderId !== null, fn ($query) => $query->where('order_id', $orderId))
            ->latest('id')
            ->first();

        if (! $otp) {
            return false;
        }

        if ($otp->isExpired()) {
            return false;
        }

        if ($otp->attempts >= OtpCode::MAX_ATTEMPTS) {
            return false;
        }

        if (! Hash::check($code, $otp->code_hash)) {
            $otp->increment('attempts');

            return false;
        }

        $otp->update(['consumed_at' => now()]);

        return true;
    }

    private function deliver(string $provider, string $purpose, ?string $phone, string $code, $expiresAt): void
    {
        $target = $phone ?? 'user internal';

        match ($provider) {
            'log' => Log::info('OTP dikirim', [
                'purpose' => $purpose,
                'phone' => $target,
                'code' => $code,
                'expires_at' => $expiresAt->toIso8601String(),
            ]),
            // Placeholder provider lain (WA) — sengaja tidak mengirim apa pun di dev.
            default => Log::info('OTP provider dummy', [
                'provider' => $provider,
                'purpose' => $purpose,
                'phone' => $target,
                'code_preview' => Str::mask($code, '*', 2, 2),
            ]),
        };
    }
}
