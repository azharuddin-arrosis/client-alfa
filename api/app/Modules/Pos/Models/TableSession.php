<?php

namespace App\Modules\Pos\Models;

use App\Models\User;
use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Models\DiningTable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TableSession extends Model
{
    protected $fillable = [
        'branch_id', 'table_id', 'opened_by', 'pax', 'status', 'opened_at', 'closed_at',
    ];

    protected function casts(): array
    {
        return [
            'pax' => 'integer',
            'opened_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function table(): BelongsTo
    {
        return $this->belongsTo(DiningTable::class, 'table_id');
    }

    public function openedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by');
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }
}
