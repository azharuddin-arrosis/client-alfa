<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Pos\Services\VoucherService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VoucherController extends Controller
{
    public function __construct(private readonly VoucherService $vouchers)
    {
    }

    /**
     * Cek voucher sebelum checkout: kembalikan label & nominal potongan.
     */
    public function check(Request $request): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:30'],
            'subtotal' => ['required', 'integer', 'min:0'],
        ]);

        $voucher = $this->vouchers->resolve($data['code'], $data['subtotal']);

        return response()->json([
            'data' => [
                'code' => strtoupper($voucher->code),
                'label' => $voucher->label,
                'discount' => $voucher->discountFor($data['subtotal']),
            ],
        ]);
    }
}
