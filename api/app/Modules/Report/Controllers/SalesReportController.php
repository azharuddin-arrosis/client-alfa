<?php

namespace App\Modules\Report\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Report\Services\ReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SalesReportController extends Controller
{
    public function __construct(private readonly ReportService $reports)
    {
    }

    public function sales(Request $request): JsonResponse
    {
        abort_unless($request->user()?->can('report.sales'), 403);

        return response()->json(['data' => $this->reports->sales($request)]);
    }

    public function topProducts(Request $request): JsonResponse
    {
        abort_unless($request->user()?->can('report.sales'), 403);

        return response()->json(['data' => $this->reports->topProducts($request)]);
    }

    public function peakHours(Request $request): JsonResponse
    {
        abort_unless($request->user()?->can('report.sales'), 403);

        return response()->json(['data' => $this->reports->peakHours($request)]);
    }
}
