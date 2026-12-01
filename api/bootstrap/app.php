<?php

use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        then: function () {
            Route::middleware('api')
                ->prefix('api')
                ->group(base_path('routes/pos-advanced.php'));

            foreach (['crm', 'order-v2', 'reservation', 'attendance', 'public', 'reports', 'admin-extra', 'monitoring', 'recipes', 'opname', 'purchase', 'rbac', 'security', 'schedule'] as $file) {
                if (file_exists(base_path("routes/{$file}.php"))) {
                    Route::middleware('api')
                        ->prefix('api')
                        ->group(base_path("routes/{$file}.php"));
                }
            }
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'abilities' => \Laravel\Sanctum\Http\Middleware\CheckAbilities::class,
            'ability' => \Laravel\Sanctum\Http\Middleware\CheckForAnyAbility::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn ($request) => $request->is('api/*') || $request->expectsJson()
        );

        // 403 dari abort_if/abort_unless: pesan ramah & konsisten untuk client.
        $exceptions->render(function (\Illuminate\Auth\Access\AuthorizationException $e, $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return response()->json([
                'message' => 'Anda tidak memiliki akses untuk aksi ini.',
                'code' => 'forbidden',
            ], 403);
        });

        // abort(403) melempar HttpException (bukan AuthorizationException).
        $exceptions->render(function (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $e, $request) {
            if ($e->getStatusCode() !== 403) {
                return null;
            }
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return response()->json([
                'message' => 'Anda tidak memiliki akses untuk aksi ini.',
                'code' => 'forbidden',
            ], 403);
        });

        // Parameter ID tidak valid (mis. "NaN") jangan sampai jadi 500 SQLSTATE 22P02.
        $exceptions->render(function (\Illuminate\Database\QueryException $e, $request) {
            $message = $e->getMessage();

            if (str_contains($message, '22P02') || str_contains($message, 'invalid input syntax')) {
                if (! $request->is('api/*') && ! $request->expectsJson()) {
                    return null;
                }

                return response()->json([
                    'message' => 'Data tidak ditemukan atau parameter tidak valid.',
                    'code' => 'invalid_parameter',
                ], 404);
            }

            return null;
        });

        // Cast "NaN"/nilai non-numerik ke int pada route binding.
        $exceptions->render(function (\ValueError $e, $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return response()->json([
                'message' => 'Parameter tidak valid.',
                'code' => 'invalid_parameter',
            ], 422);
        });

        // Monitoring: catat exception tak tertangani ke system_events.
        // EventLogger menelan error DB sendiri agar tidak terjadi rekursi.
        $exceptions->report(function (Throwable $e): void {
            if ($e instanceof \Illuminate\Validation\ValidationException
                || $e instanceof \Illuminate\Auth\AuthenticationException
                || $e instanceof \Symfony\Component\HttpKernel\Exception\HttpExceptionInterface) {
                return;
            }

            try {
                app(\App\Modules\Monitoring\Services\EventLogger::class)->log('error', $e->getMessage(), [
                    'class' => get_class($e),
                    'file' => $e->getFile(),
                    'line' => $e->getLine(),
                    'url' => request()?->fullUrl(),
                ]);
            } catch (\Throwable) {
                // jangan pernah melempar dari hook monitoring
            }
        });
    })->create();
