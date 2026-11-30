<?php

namespace App\Modules\Inventory\Models;

use Illuminate\Database\Eloquent\Model;

class StockDeduction extends Model
{
    protected $fillable = ['order_id', 'branch_id', 'status', 'lines', 'note'];

    protected function casts(): array
    {
        return ['lines' => 'array'];
    }
}
