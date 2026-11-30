<?php

namespace App\Modules\Monitoring\Services;

use App\Modules\Monitoring\Models\SystemEvent;
use Illuminate\Support\Facades\Auth;
use Throwable;

/**
 * Menyimpan event monitoring ke tabel system_events.
 *
 * Sengaja menelan semua exception: logger ini dipanggil dari exception handler
 * global, jadi kegagalan DB tidak boleh memicu rekursi/report berulang.
 */
class EventLogger
{
    public function log(string $level, string $message, array $context = [], string $source = 'api'): void
    {
        try {
            $level = in_array($level, SystemEvent::LEVELS, true) ? $level : 'info';
            $source = in_array($source, SystemEvent::SOURCES, true) ? $source : 'api';

            $request = app()->runningInConsole() ? null : request();

            SystemEvent::query()->create([
                'level' => $level,
                'source' => $source,
                'message' => mb_substr($message, 0, 10000),
                'context' => $context ?: null,
                'user_id' => $this->currentUserId(),
                'ip' => $request?->ip(),
                'url' => $request ? mb_substr($request->fullUrl(), 0, 2000) : null,
                'created_at' => now(),
            ]);
        } catch (Throwable) {
            // Jangan pernah melempar dari jalur logging.
        }
    }

    private function currentUserId(): ?int
    {
        try {
            return Auth::id() ?? Auth::guard('sanctum')->id();
        } catch (Throwable) {
            return null;
        }
    }
}
