<?php

namespace App\Modules\Pos\Services;

use App\Modules\Pos\Models\Voucher;
use Illuminate\Validation\ValidationException;

class VoucherService
{
    public function resolve(string $code, int $base): Voucher
    {
        $voucher = Voucher::query()->whereRaw('upper(code) = ?', [strtoupper(trim($code))])->first();

        if (! $voucher || ! $voucher->is_active) {
            throw ValidationException::withMessages(['voucher_code' => ['Voucher tidak ditemukan atau tidak aktif.']]);
        }

        $today = now()->startOfDay();

        if ($voucher->valid_from && $today->lt($voucher->valid_from->startOfDay())) {
            throw ValidationException::withMessages(['voucher_code' => ['Voucher belum berlaku.']]);
        }

        if ($voucher->valid_to && $today->gt($voucher->valid_to->endOfDay())) {
            throw ValidationException::withMessages(['voucher_code' => ['Voucher sudah kedaluwarsa.']]);
        }

        if ($voucher->usage_limit !== null && $voucher->used_count >= $voucher->usage_limit) {
            throw ValidationException::withMessages(['voucher_code' => ['Kuota voucher habis.']]);
        }

        if ($base < $voucher->min_purchase) {
            throw ValidationException::withMessages([
                'voucher_code' => ['Minimal belanja untuk voucher ini belum terpenuhi.'],
            ]);
        }

        return $voucher;
    }
}
