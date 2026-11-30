<?php

namespace App\Modules\Crm\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Customer extends Model
{
    protected $attributes = [
        'loyalty_points' => 0,
        'is_active' => true,
    ];

    protected $fillable = [
        'name', 'phone', 'email', 'birth_date', 'notes',
        'loyalty_points', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'birth_date' => 'date',
            'loyalty_points' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function loyaltyLedger(): HasMany
    {
        return $this->hasMany(LoyaltyLedger::class)->latest('id');
    }
}
