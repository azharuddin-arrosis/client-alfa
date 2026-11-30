<?php

namespace App\Modules\Pos\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    protected $fillable = [
        'order_id', 'split_id', 'method', 'amount', 'tendered', 'change_amount', 'reference',
        'guest_label', 'user_id', 'paid_at',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'integer',
            'tendered' => 'integer',
            'change_amount' => 'integer',
            'paid_at' => 'datetime',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function split(): BelongsTo
    {
        return $this->belongsTo(OrderSplit::class, 'split_id');
    }
}
