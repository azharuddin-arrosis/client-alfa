<?php

namespace App\Modules\Auth\Services;

use App\Models\User;
use App\Modules\Monitoring\Services\EventLogger;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthService
{
    public function __construct(private readonly EventLogger $events)
    {
    }

    /**
     * @return array{0: User, 1: string}
     */
    public function login(array $credentials): array
    {
        $user = User::query()
            ->with('branch')
            ->where('email', $credentials['email'])
            ->first();

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            $this->events->log('warning', 'auth.login_failed', [
                'email' => $credentials['email'],
                'reason' => 'invalid_credentials',
            ]);

            throw ValidationException::withMessages([
                'email' => ['Email atau password salah.'],
            ]);
        }

        if (! $user->is_active) {
            throw new AuthorizationException('Akun dinonaktifkan, hubungi admin.');
        }

        $token = $user
            ->createToken(
                $credentials['device_name'] ?? 'admin',
                ['admin'],
                now()->addMinutes((int) config('resto.auth.admin_ttl_minutes', 720)),
            )
            ->plainTextToken;

        $this->events->log('info', 'auth.login', [
            'device' => $credentials['device_name'] ?? 'admin',
        ]);

        $user->forceFill(['last_login_at' => now()])->save();
        $user->loadMissing('roles', 'permissions');

        return [$user, $token];
    }

    public function verifyPin(User $user, string $pin): User
    {
        if (! $user->verifyPin($pin)) {
            throw ValidationException::withMessages([
                'pin' => ['PIN salah.'],
            ]);
        }

        return $user;
    }
}
