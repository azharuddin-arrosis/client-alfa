<?php

namespace App\Modules\Crm\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Modules\Crm\Models\OtpCode */
class OtpResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'purpose' => $this->purpose,
            'phone' => $this->phone,
            'order_id' => $this->order_id,
            'expires_at' => $this->expires_at?->toIso8601String(),
            'consumed_at' => $this->consumed_at?->toIso8601String(),
            'attempts' => $this->attempts,
        ];
    }
}
