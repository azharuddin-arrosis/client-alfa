<?php

namespace App\Modules\Attendance\Models;

use App\Modules\Branch\Models\Concerns\BranchScoped;
use Illuminate\Database\Eloquent\Model;

class Attendance extends Model
{
    use BranchScoped;

    /** Tabel hanya punya kolom `created_at`. */
    public $timestamps = false;

    protected $fillable = [
        'branch_id', 'user_id', 'type', 'method', 'at', 'lat', 'lng',
        'accuracy', 'device', 'source_ref', 'created_at',
    ];

    protected function casts(): array
    {
        return [
            'at' => 'datetime',
            'lat' => 'decimal:7',
            'lng' => 'decimal:7',
            'accuracy' => 'decimal:2',
            'created_at' => 'datetime',
        ];
    }
}
