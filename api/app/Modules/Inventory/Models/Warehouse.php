<?php

namespace App\Modules\Inventory\Models;

use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Models\Concerns\BranchScoped;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Warehouse extends Model
{
    use BranchScoped;

    protected $fillable = ['branch_id', 'code', 'name', 'type', 'is_active'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function stockLevels(): HasMany
    {
        return $this->hasMany(StockLevel::class);
    }

    public function mutations(): HasMany
    {
        return $this->hasMany(StockMutation::class);
    }
}
