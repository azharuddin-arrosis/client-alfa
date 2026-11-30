<?php

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Requests\LoginRequest;
use App\Modules\Auth\Requests\VerifyPinRequest;
use App\Modules\Auth\Resources\UserResource;
use App\Modules\Auth\Services\AuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class AuthController extends Controller
{
    public function __construct(private readonly AuthService $authService)
    {
    }

    public function login(LoginRequest $request): JsonResponse
    {
        [$user, $token] = $this->authService->login($request->validated());

        return response()->json([
            'token' => $token,
            'user' => new UserResource($user),
        ]);
    }

    public function logout(Request $request): Response
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->noContent();
    }

    public function me(Request $request): UserResource
    {
        return new UserResource(
            $request->user()->loadMissing('branch', 'roles', 'permissions')
        );
    }

    public function verifyPin(VerifyPinRequest $request): JsonResponse
    {
        $user = $this->authService->verifyPin($request->user(), $request->validated('pin'));

        return response()->json([
            'ok' => true,
            'user' => new UserResource($user->loadMissing('branch', 'roles', 'permissions')),
        ]);
    }
}
