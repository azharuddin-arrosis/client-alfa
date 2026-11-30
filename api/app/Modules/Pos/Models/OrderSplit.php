<?php

namespace App\Modules\Pos\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class OrderSplit extends Model
{
    protected $fillable = [
        'order_id', 'label', 'type', 'amount', 'paid_total', 'status',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'integer',
            'paid_total' => 'integer',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'split_id');
    }
}
