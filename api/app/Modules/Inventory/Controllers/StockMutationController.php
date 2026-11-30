<?php

namespace App\Modules\Inventory\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Models\StockMutation;
use App\Modules\Inventory\Resources\StockMutationResource;
use Illuminate\Http\Request;

class StockMutationController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user()->can('stock.read'), 403);

        $perPage = min(100, max(1, $request->integer('per_page', 25)));

        $mutations = StockMutation::query()
            ->when($request->integer('warehouse_id'), fn ($query, $id) => $query->where('warehouse_id', $id))
            ->when($request->integer('item_id'), fn ($query, $id) => $query->where('item_id', $id))
            ->when($request->string('type')->toString(), fn ($query, $type) => $query->where('type', $type))
            ->when($request->date('date_from'), fn ($query, $date) => $query->whereDate('occurred_at', '>=', $date))
            ->when($request->date('date_to'), fn ($query, $date) => $query->whereDate('occurred_at', '<=', $date))
            ->orderByDesc('occurred_at')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        return response()->json([
            'data' => StockMutationResource::collection($mutations->items())->resolve(),
            'meta' => [
                'current_page' => $mutations->currentPage(),
                'per_page' => $mutations->perPage(),
                'last_page' => $mutations->lastPage(),
                'total' => $mutations->total(),
            ],
        ]);
    }
}
