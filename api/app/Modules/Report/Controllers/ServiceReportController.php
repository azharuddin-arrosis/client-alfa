<?php

namespace App\Modules\Report\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Report\Services\ReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ServiceReportController extends Controller
{
    public function __construct(private readonly ReportService $reports)
    {
    }

    public function serviceLevel(Request $request): JsonResponse
    {
        abort_unless($request->user()?->can('report.sales'), 403);

        return response()->json(['data' => $this->reports->serviceLevel($request)]);
    }

    public function waiterPerformance(Request $request): JsonResponse
    {
        abort_unless($request->user()?->can('report.sales'), 403);

        return response()->json(['data' => $this->reports->waiterPerformance($request)]);
    }
}
