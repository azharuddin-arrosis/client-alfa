<?php

namespace App\Modules\Pos\Models;

use App\Modules\Menu\Models\MenuItem;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderItem extends Model
{
    protected $fillable = [
        'order_id', 'menu_item_id', 'name', 'unit_price', 'base_price', 'qty',
        'line_total', 'discount_total', 'note',
        'kitchen_status', 'station', 'started_at', 'ready_at',
    ];

    protected function casts(): array
    {
        return [
            'unit_price' => 'integer',
            'base_price' => 'integer',
            'qty' => 'integer',
            'line_total' => 'integer',
            'discount_total' => 'integer',
            'started_at' => 'datetime',
            'ready_at' => 'datetime',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function menuItem(): BelongsTo
    {
        return $this->belongsTo(MenuItem::class);
    }
}
