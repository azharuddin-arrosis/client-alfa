<?php

namespace Tests\Feature;

use App\Modules\Reservation\Services\WhatsAppNotifier;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

class WhatsAppNotifierTest extends TestCase
{
    public function test_log_driver_writes_message_and_reports_sent(): void
    {
        config(['resto.wa.provider' => 'log']);
        Log::spy();

        $result = app(WhatsAppNotifier::class)->send('081200000001', 'Meja siap');

        $this->assertSame(['provider' => 'log', 'status' => 'sent', 'to' => '081200000001'], $result);
        Log::shouldHaveReceived('info')->withArgs(fn ($message, $context) => $message === 'whatsapp.message'
            && $context['to'] === '081200000001');
    }

    public function test_fonnte_driver_posts_to_endpoint_with_token(): void
    {
        config([
            'resto.wa.provider' => 'fonnte',
            'resto.wa.token' => 'secret-token',
            'resto.wa.endpoint' => 'https://api.fonnte.test/send',
            'resto.wa.sender' => 'Saji',
        ]);

        Http::fake(['api.fonnte.test/*' => Http::response(['status' => true], 200)]);

        $result = app(WhatsAppNotifier::class)->send('081200000002', 'Halo');

        $this->assertSame('sent', $result['status']);
        $this->assertSame('fonnte', $result['provider']);

        Http::assertSent(fn ($request) => $request->url() === 'https://api.fonnte.test/send'
            && $request['target'] === '081200000002'
            && $request->hasHeader('Authorization', 'secret-token'));
    }

    public function test_fonnte_without_token_is_skipped(): void
    {
        config(['resto.wa.provider' => 'fonnte', 'resto.wa.token' => null]);

        $result = app(WhatsAppNotifier::class)->send('081200000003', 'Halo');

        $this->assertSame('skipped', $result['status']);
    }

    public function test_failed_provider_response_is_reported(): void
    {
        config([
            'resto.wa.provider' => 'http',
            'resto.wa.endpoint' => 'https://wa.test/send',
            'resto.wa.token' => 'abc',
        ]);

        Http::fake(['wa.test/*' => Http::response(['error' => 'boom'], 500)]);

        $result = app(WhatsAppNotifier::class)->send('081200000004', 'Halo');

        $this->assertSame('failed', $result['status']);
    }
}
