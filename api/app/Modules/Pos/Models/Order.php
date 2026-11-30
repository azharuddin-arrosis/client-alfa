<?php

namespace App\Modules\Pos\Models;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Models\DiningTable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Order extends Model
{
    protected $fillable = [
        'code', 'branch_id', 'shift_id', 'user_id', 'approved_by', 'table_id', 'table_session_id',
        'parent_order_id', 'split_from_order_id', 'type', 'channel', 'guest_count',
        'customer_id', 'customer_name', 'address', 'plate_number', 'source_token', 'scheduled_at', 'status',
        'subtotal', 'discount_total', 'voucher_code', 'voucher_discount', 'manual_discount',
        'manual_discount_reason', 'service_total', 'tax_total', 'rounding_total', 'grand_total',
        'deposit_amount', 'paid_at', 'voided_at', 'void_reason',
    ];

    protected function casts(): array
    {
        return [
            'scheduled_at' => 'datetime',
            'paid_at' => 'datetime',
            'voided_at' => 'datetime',
            'guest_count' => 'integer',
            'subtotal' => 'integer',
            'discount_total' => 'integer',
            'voucher_discount' => 'integer',
            'manual_discount' => 'integer',
            'service_total' => 'integer',
            'tax_total' => 'integer',
            'rounding_total' => 'integer',
            'grand_total' => 'integer',
            'deposit_amount' => 'integer',
            'customer_id' => 'integer',
            'table_session_id' => 'integer',
            'parent_order_id' => 'integer',
            'split_from_order_id' => 'integer',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function table(): BelongsTo
    {
        return $this->belongsTo(DiningTable::class, 'table_id');
    }

    public function tableSession(): BelongsTo
    {
        return $this->belongsTo(TableSession::class, 'table_session_id');
    }

    public function splits(): HasMany
    {
        return $this->hasMany(OrderSplit::class);
    }

    public function events(): HasMany
    {
        return $this->hasMany(OrderEvent::class)->orderBy('created_at')->orderBy('id');
    }

    public function parentOrder(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_order_id');
    }

    public function childOrders(): HasMany
    {
        return $this->hasMany(self::class, 'parent_order_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    public function paidTotal(): int
    {
        return (int) $this->payments()->sum('amount');
    }

    public static function nextCode(int $branchId): string
    {
        $prefix = 'INV-'.now()->format('Ymd').'-';

        $count = static::query()
            ->where('branch_id', $branchId)
            ->where('code', 'like', $prefix.'%')
            ->count();

        return $prefix.str_pad((string) ($count + 1), 4, '0', STR_PAD_LEFT);
    }
}
