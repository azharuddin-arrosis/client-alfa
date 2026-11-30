<?php

namespace App\Modules\Monitoring\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Monitoring\Models\SystemEvent;
use App\Modules\Monitoring\Services\EventLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;

class MonitoringController extends Controller
{
    public function __construct(private readonly EventLogger $logger)
    {
    }

    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user() !== null, 401);

        $perPage = min(100, max(1, $request->integer('per_page', 25)));

        $events = SystemEvent::query()
            ->when($request->string('level')->toString(), fn ($q, $level) => $q->where('level', $level))
            ->when($request->string('source')->toString(), fn ($q, $source) => $q->where('source', $source))
            ->when($request->date('date_from'), fn ($q, $date) => $q->where('created_at', '>=', $date->copy()->startOfDay()))
            ->when($request->date('date_to'), fn ($q, $date) => $q->where('created_at', '<', $date->copy()->addDay()->startOfDay()))
            ->when($request->string('q')->toString(), function ($q, $term) {
                $q->where(function ($inner) use ($term) {
                    $inner->where('message', 'ilike', "%{$term}%")
                        ->orWhere('url', 'ilike', "%{$term}%");
                });
            })
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        return response()->json([
            'data' => $events->getCollection()->map(fn (SystemEvent $event) => $this->payload($event))->values(),
            'meta' => [
                'current_page' => $events->currentPage(),
                'per_page' => $events->perPage(),
                'last_page' => $events->lastPage(),
                'total' => $events->total(),
            ],
        ]);
    }

    public function stats(Request $request): JsonResponse
    {
        abort_unless($request->user() !== null, 401);

        $since = now()->subDay();
        $today = now()->startOfDay();

        $byLevel = SystemEvent::query()
            ->where('created_at', '>=', $since)
            ->selectRaw('level, count(*) as total')
            ->groupBy('level')
            ->pluck('total', 'level');

        $levels = [];
        foreach (SystemEvent::LEVELS as $level) {
            $levels[$level] = (int) ($byLevel[$level] ?? 0);
        }

        return response()->json([
            'data' => [
                'by_level' => $levels,
                'total_24h' => array_sum($levels),
                'total_today' => SystemEvent::query()->where('created_at', '>=', $today)->count(),
                'generated_at' => now()->toIso8601String(),
            ],
        ]);
    }

    /**
     * Endpoint publik untuk error dari klien (PWA/POS). Auth opsional:
     * bila token Sanctum valid, user_id ikut tercatat.
     */
    public function clientErrors(Request $request): JsonResponse
    {
        $data = $request->validate([
            'message' => ['required', 'string', 'max:2000'],
            'stack' => ['nullable', 'string', 'max:20000'],
            'url' => ['nullable', 'string', 'max:2000'],
            'user_agent' => ['nullable', 'string', 'max:500'],
            'level' => ['nullable', 'in:debug,info,warning,error,critical'],
        ]);

        try {
            $userId = Auth::guard('sanctum')->id();
        } catch (\Throwable) {
            $userId = null;
        }

        SystemEvent::query()->create([
            'level' => $data['level'] ?? 'error',
            'source' => 'client',
            'message' => $data['message'],
            'context' => array_filter([
                'stack' => $data['stack'] ?? null,
                'user_agent' => $data['user_agent'] ?? null,
            ]),
            'user_id' => $userId,
            'ip' => $request->ip(),
            'url' => $data['url'] ?? $request->headers->get('referer'),
            'created_at' => now(),
        ]);

        return response()->json(['data' => ['received' => true]], 201);
    }

    public function destroy(Request $request): JsonResponse
    {
        abort_unless($request->user()?->can('settings.manage'), 403);

        $data = $request->validate([
            'before' => ['required', 'date'],
        ]);

        $before = Carbon::parse($data['before'])->startOfDay();

        $deleted = SystemEvent::query()->where('created_at', '<', $before)->delete();

        $this->logger->log('warning', 'Monitoring events purged', [
            'before' => $before->toIso8601String(),
            'deleted' => $deleted,
        ]);

        return response()->json(['data' => ['deleted' => $deleted, 'before' => $before->toIso8601String()]]);
    }

    private function payload(SystemEvent $event): array
    {
        return [
            'id' => $event->id,
            'level' => $event->level,
            'source' => $event->source,
            'message' => $event->message,
            'context' => $event->context,
            'user_id' => $event->user_id,
            'ip' => $event->ip,
            'url' => $event->url,
            'created_at' => $event->created_at?->toIso8601String(),
        ];
    }
}
