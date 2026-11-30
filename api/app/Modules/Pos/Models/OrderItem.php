<?php

namespace App\Modules\Pos\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderItem extends Model
{
    protected $fillable = [
        'order_id', 'menu_item_id', 'name', 'unit_price', 'base_price', 'qty',
        'line_total', 'discount_total', 'note',
    ];

    protected function casts(): array
    {
        return [
            'unit_price' => 'integer',
            'base_price' => 'integer',
            'qty' => 'integer',
            'line_total' => 'integer',
            'discount_total' => 'integer',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }
}
