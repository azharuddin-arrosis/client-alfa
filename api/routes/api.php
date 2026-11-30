<?php

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::get('/health', function () {
    $db = 'ok';

    try {
        DB::select('select 1');
    } catch (Throwable $e) {
        $db = 'error';
    }

    return response()->json([
        'status' => $db === 'ok' ? 'ok' : 'degraded',
        'app' => config('app.name'),
        'env' => app()->environment(),
        'database' => $db,
        'time' => now()->toIso8601String(),
    ]);
});
