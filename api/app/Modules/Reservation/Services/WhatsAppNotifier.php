<?php

namespace App\Modules\Reservation\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Notifier WhatsApp.
 *
 * Driver:
 * - `log`    : tulis ke storage/logs/laravel.log (default dev, tanpa API).
 * - `fonnte` : POST ke endpoint Fonnte dengan header Authorization token.
 * - `http`   : POST generik `{target, message, sender}` ke endpoint sendiri.
 *
 * Konfigurasi: `resto.wa.*` (lihat config/resto.php dan .env).
 */
class WhatsAppNotifier
{
    /**
     * @param  array<string, mixed>  $context
     * @return array{provider:string,status:string,to:string,error?:string}
     */
    public function send(string $phone, string $message, array $context = []): array
    {
        $provider = (string) config('resto.wa.provider', 'log');

        return match ($provider) {
            'fonnte' => $this->fonnte($phone, $message, $context),
            'http' => $this->http($phone, $message, $context),
            default => $this->logDriver($phone, $message, $context),
        };
    }

    /**
     * @param  array<string, mixed>  $context
     * @return array{provider:string,status:string,to:string}
     */
    private function logDriver(string $phone, string $message, array $context): array
    {
        Log::info('whatsapp.message', array_merge([
            'to' => $phone,
            'message' => $message,
        ], $context));

        return ['provider' => 'log', 'status' => 'sent', 'to' => $phone];
    }

    /**
     * @param  array<string, mixed>  $context
     * @return array{provider:string,status:string,to:string,error?:string}
     */
    private function fonnte(string $phone, string $message, array $context): array
    {
        $token = (string) config('resto.wa.token');
        $endpoint = (string) (config('resto.wa.endpoint') ?: 'https://api.fonnte.com/send');

        if ($token === '') {
            return $this->missingConfig('fonnte', $phone, $context);
        }

        return $this->post($endpoint, $phone, $message, $context, [
            'Authorization' => $token,
        ]);
    }

    /**
     * @param  array<string, mixed>  $context
     * @return array{provider:string,status:string,to:string,error?:string}
     */
    private function http(string $phone, string $message, array $context): array
    {
        $endpoint = (string) config('resto.wa.endpoint');

        if ($endpoint === '') {
            return $this->missingConfig('http', $phone, $context);
        }

        $headers = [];
        $token = (string) config('resto.wa.token');
        if ($token !== '') {
            $headers['Authorization'] = 'Bearer '.$token;
        }

        return $this->post($endpoint, $phone, $message, $context, $headers);
    }

    /**
     * @param  array<string, mixed>  $context
     * @param  array<string, string>  $headers
     * @return array{provider:string,status:string,to:string,error?:string}
     */
    private function post(string $endpoint, string $phone, string $message, array $context, array $headers): array
    {
        $provider = (string) config('resto.wa.provider', 'http');

        try {
            $response = Http::withHeaders($headers)
                ->timeout(8)
                ->acceptJson()
                ->post($endpoint, [
                    'target' => $phone,
                    'message' => $message,
                    'sender' => config('resto.wa.sender'),
                ]);

            if (! $response->successful()) {
                Log::warning('whatsapp.failed', [
                    'provider' => $provider,
                    'to' => $phone,
                    'status' => $response->status(),
                    'body' => mb_substr($response->body(), 0, 500),
                ] + $context);

                return [
                    'provider' => $provider,
                    'status' => 'failed',
                    'to' => $phone,
                    'error' => 'HTTP '.$response->status(),
                ];
            }

            Log::info('whatsapp.sent', ['provider' => $provider, 'to' => $phone] + $context);

            return ['provider' => $provider, 'status' => 'sent', 'to' => $phone];
        } catch (Throwable $exception) {
            Log::warning('whatsapp.error', [
                'provider' => $provider,
                'to' => $phone,
                'error' => $exception->getMessage(),
            ] + $context);

            return [
                'provider' => $provider,
                'status' => 'failed',
                'to' => $phone,
                'error' => $exception->getMessage(),
            ];
        }
    }

    /**
     * @param  array<string, mixed>  $context
     * @return array{provider:string,status:string,to:string,error:string}
     */
    private function missingConfig(string $provider, string $phone, array $context): array
    {
        Log::warning('whatsapp.provider_not_configured', [
            'provider' => $provider,
            'to' => $phone,
        ] + $context);

        return [
            'provider' => $provider,
            'status' => 'skipped',
            'to' => $phone,
            'error' => 'Konfigurasi WA belum lengkap.',
        ];
    }
}
