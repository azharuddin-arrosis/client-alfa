<?php

namespace App\Modules\Pos\Models;

use App\Modules\Menu\Models\MenuItem;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderItem extends Model
{
    protected $fillable = [
        'order_id', 'parent_item_id', 'split_id', 'menu_item_id', 'name', 'unit_price', 'base_price', 'qty',
        'seat_no', 'line_total', 'discount_total', 'note', 'variant_summary', 'variants_total',
        'kitchen_status', 'station', 'started_at', 'ready_at', 'served_by',
    ];

    protected function casts(): array
    {
        return [
            'unit_price' => 'integer',
            'base_price' => 'integer',
            'qty' => 'integer',
            'seat_no' => 'integer',
            'line_total' => 'integer',
            'discount_total' => 'integer',
            'variants_total' => 'integer',
            'variant_summary' => 'array',
            'started_at' => 'datetime',
            'ready_at' => 'datetime',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function servedBy(): BelongsTo
    {
        return $this->belongsTo(\App\Models\User::class, 'served_by');
    }

    public function menuItem(): BelongsTo
    {
        return $this->belongsTo(MenuItem::class);
    }
}
