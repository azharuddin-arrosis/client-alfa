<?php

namespace App\Modules\Crm\Models;

use App\Models\User;
use App\Modules\Pos\Models\Order;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LoyaltyLedger extends Model
{
    /** Hanya punya kolom created_at. */
    public const UPDATED_AT = null;

    protected $table = 'loyalty_ledger';

    public const TYPE_EARN = 'earn';

    public const TYPE_REDEEM = 'redeem';

    public const TYPE_ADJUST = 'adjust';

    public const TYPE_EXPIRE = 'expire';

    protected $fillable = [
        'customer_id', 'order_id', 'type', 'points',
        'balance_after', 'note', 'user_id',
    ];

    protected function casts(): array
    {
        return [
            'points' => 'integer',
            'balance_after' => 'integer',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
