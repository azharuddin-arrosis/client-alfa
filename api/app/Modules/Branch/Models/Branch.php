<?php

namespace App\Modules\Branch\Models;

use App\Modules\Branch\Models\Concerns\BranchScoped;
use Database\Factories\BranchFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use App\Models\User;

class Branch extends Model
{
    use BranchScoped, HasFactory;

    protected $fillable = [
        'code',
        'name',
        'area',
        'timezone',
        'service_rate',
        'tax_rate',
        'tax_label',
        'tax_included',
        'rounding_to',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    protected static function newFactory(): BranchFactory
    {
        return BranchFactory::new();
    }

    public function diningTables(): HasMany
    {
        return $this->hasMany(DiningTable::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    /**
     * Branch scopes on its own primary key, not a `branch_id` column.
     */
    public function getBranchScopeColumn(): string
    {
        return 'id';
    }
}
