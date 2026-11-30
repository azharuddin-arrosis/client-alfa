<?php

namespace App\Modules\Security\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Keamanan akun: sesi/token aktif, cabut sesi, dan ringkasan event keamanan.
 * Semua data diambil dari personal_access_tokens & system_events.
 */
class SecurityController extends Controller
{
    public function overview(Request $request): JsonResponse
    {
        abort_unless($request->user()?->can('settings.manage'), 403);

        $currentId = $request->user()->currentAccessToken()?->id;

        $tokens = DB::table('personal_access_tokens as t')
            ->leftJoin('users as u', 'u.id', '=', 't.tokenable_id')
            ->where('t.tokenable_type', User::class)
            ->orderByDesc('t.last_used_at')
            ->orderByDesc('t.id')
            ->limit(200)
            ->get([
                't.id',
                't.name',
                't.abilities',
                't.created_at',
                't.last_used_at',
                't.expires_at',
                'u.id as user_id',
                'u.name as user_name',
                'u.email as user_email',
            ])
            ->map(fn ($row) => [
                'id' => (int) $row->id,
                'device' => $row->name,
                'abilities' => json_decode((string) $row->abilities, true) ?: [],
                'created_at' => $row->created_at,
                'last_used_at' => $row->last_used_at,
                'expires_at' => $row->expires_at,
                'is_current' => $currentId !== null && (int) $row->id === (int) $currentId,
                'user' => [
                    'id' => $row->user_id ? (int) $row->user_id : null,
                    'name' => $row->user_name,
                    'email' => $row->user_email,
                ],
            ])
            ->values()
            ->all();

        $weekAgo = Carbon::now()->subDays(7);

        $failed = DB::table('system_events')
            ->where('message', 'like', 'auth.login_failed%')
            ->where('created_at', '>=', $weekAgo)
            ->count();

        $events = DB::table('system_events as e')
            ->leftJoin('users as u', 'u.id', '=', 'e.user_id')
            ->where(function ($query) {
                $query->where('e.message', 'like', 'auth.%')
                    ->orWhere('e.level', 'error');
            })
            ->where('e.created_at', '>=', $weekAgo)
            ->orderByDesc('e.id')
            ->limit(100)
            ->get([
                'e.id',
                'e.level',
                'e.source',
                'e.message',
                'e.context',
                'e.ip',
                'e.created_at',
                'u.name as user_name',
            ])
            ->map(fn ($row) => [
                'id' => (int) $row->id,
                'level' => $row->level,
                'source' => $row->source,
                'message' => $row->message,
                'context' => json_decode((string) $row->context, true),
                'ip' => $row->ip,
                'user' => $row->user_name,
                'created_at' => $row->created_at,
            ])
            ->values()
            ->all();

        $lastWeek = DB::table('users')->where('last_login_at', '>=', $weekAgo)->count();

        return response()->json([
            'data' => [
                'stats' => [
                    'active_sessions' => count($tokens),
                    'users_logged_in' => $lastWeek,
                    'failed_logins_7d' => $failed,
                    'security_events_7d' => count($events),
                ],
                'sessions' => $tokens,
                'events' => $events,
            ],
        ]);
    }

    public function revoke(Request $request, int $token): JsonResponse
    {
        abort_unless($request->user()?->can('settings.manage'), 403);

        $deleted = DB::table('personal_access_tokens')
            ->where('id', $token)
            ->where('tokenable_type', User::class)
            ->delete();

        abort_if($deleted === 0, 404, 'Sesi tidak ditemukan.');

        return response()->json(['message' => 'Sesi dicabut.']);
    }

    public function revokeAll(Request $request): JsonResponse
    {
        abort_unless($request->user()?->can('settings.manage'), 403);

        $data = $request->validate([
            'scope' => ['required', 'in:others,all'],
        ]);

        $currentId = $request->user()->currentAccessToken()?->id;
        $query = DB::table('personal_access_tokens')->where('tokenable_type', User::class);

        if ($data['scope'] === 'others') {
            $query->where('tokenable_id', $request->user()->id);
            if ($currentId !== null) {
                $query->where('id', '!=', $currentId);
            }
        }

        $deleted = $query->delete();

        return response()->json([
            'message' => sprintf('%d sesi dicabut.', $deleted),
            'deleted' => $deleted,
        ]);
    }
}
