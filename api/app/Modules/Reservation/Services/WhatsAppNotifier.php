<?php

namespace App\Modules\Reservation\Services;

use Illuminate\Support\Facades\Log;

/**
 * Notifier WhatsApp sederhana.
 *
 * Driver default `log` hanya menulis ke storage/logs/laravel.log sehingga aman
 * dijalankan di dev/test tanpa API eksternal. Struktur siap untuk provider lain:
 * tambahkan blok driver di `send()` dan isi config `resto.wa.*`.
 */
class WhatsAppNotifier
{
    /**
     * @param  array<string, mixed>  $context
     * @return array{provider:string,status:string,to:string}
     */
    public function send(string $phone, string $message, array $context = []): array
    {
        $provider = (string) config('resto.wa.provider', 'log');

        if ($provider !== 'log') {
            // Provider eksternal belum diaktifkan. Jangan pernah memanggil API
            // dari sini sampai integrasi disetujui; catat agar tidak hilang.
            Log::warning('whatsapp.provider_not_configured', [
                'provider' => $provider,
                'to' => $phone,
            ]);

            return ['provider' => $provider, 'status' => 'skipped', 'to' => $phone];
        }

        Log::info('whatsapp.message', array_merge([
            'to' => $phone,
            'message' => $message,
        ], $context));

        return ['provider' => 'log', 'status' => 'sent', 'to' => $phone];
    }
}
