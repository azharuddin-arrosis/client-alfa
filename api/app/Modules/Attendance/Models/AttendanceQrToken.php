<?php

namespace App\Modules\Attendance\Models;

use App\Modules\Branch\Models\Concerns\BranchScoped;
use Illuminate\Database\Eloquent\Model;

class AttendanceQrToken extends Model
{
    use BranchScoped;

    protected $fillable = [
        'branch_id', 'token', 'expires_at', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
        ];
    }
}
