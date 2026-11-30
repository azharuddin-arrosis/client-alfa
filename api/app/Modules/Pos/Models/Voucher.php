<?php

namespace App\Modules\Pos\Models;

use Illuminate\Database\Eloquent\Model;

class Voucher extends Model
{
    protected $fillable = [
        'code', 'label', 'type', 'value', 'min_purchase', 'max_discount',
        'valid_from', 'valid_to', 'usage_limit', 'used_count', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'value' => 'integer',
            'min_purchase' => 'integer',
            'max_discount' => 'integer',
            'valid_from' => 'date',
            'valid_to' => 'date',
            'usage_limit' => 'integer',
            'used_count' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function discountFor(int $base): int
    {
        $discount = $this->type === 'percent'
            ? (int) round($base * $this->value / 100)
            : $this->value;

        if ($this->max_discount) {
            $discount = min($discount, $this->max_discount);
        }

        return max(0, min($discount, $base));
    }
}
