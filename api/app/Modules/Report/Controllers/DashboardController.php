<?php

namespace App\Modules\Report\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Report\Services\DashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function __construct(private readonly DashboardService $dashboard)
    {
    }

    public function summary(Request $request): JsonResponse
    {
        abort_unless($request->user()?->can('report.sales'), 403);

        return response()->json(['data' => $this->dashboard->summary($request)]);
    }
}
