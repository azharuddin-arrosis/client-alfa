<?php

namespace App\Modules\Reservation\Models;

use App\Modules\Branch\Models\Concerns\BranchScoped;
use App\Modules\Pos\Models\Order;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Reservation extends Model
{
    use BranchScoped;

    protected $fillable = [
        'branch_id', 'customer_name', 'phone', 'pax', 'slot_start', 'slot_end',
        'status', 'deposit_required', 'deposit_paid', 'deposit_method', 'deposit_paid_at',
        'deposit_refunded_at', 'deposit_reference', 'order_id', 'notes', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'pax' => 'integer',
            'slot_start' => 'datetime',
            'slot_end' => 'datetime',
            'deposit_required' => 'integer',
            'deposit_paid' => 'integer',
            'deposit_paid_at' => 'datetime',
            'deposit_refunded_at' => 'datetime',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }
}
