<?php

namespace App\Modules\Reservation\Models;

use App\Modules\Branch\Models\Concerns\BranchScoped;
use Illuminate\Database\Eloquent\Model;

class WaitingList extends Model
{
    use BranchScoped;

    protected $table = 'waiting_list';

    protected $fillable = [
        'branch_id', 'name', 'phone', 'pax', 'status', 'joined_at', 'notified_at', 'note',
    ];

    protected function casts(): array
    {
        return [
            'pax' => 'integer',
            'joined_at' => 'datetime',
            'notified_at' => 'datetime',
        ];
    }
}
