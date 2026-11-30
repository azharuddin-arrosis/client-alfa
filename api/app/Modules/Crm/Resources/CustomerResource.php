<?php

namespace App\Modules\Crm\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Modules\Crm\Models\Customer */
class CustomerResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'phone' => $this->phone,
            'email' => $this->email,
            'birth_date' => $this->birth_date?->toDateString(),
            'notes' => $this->notes,
            'loyalty_points' => $this->loyalty_points,
            'is_active' => $this->is_active,
            'loyalty_ledger' => LoyaltyLedgerResource::collection($this->whenLoaded('loyaltyLedger')),
            'total_spend' => $this->when(isset($this->total_spend), fn () => $this->total_spend),
            'visits' => $this->when(isset($this->visits), fn () => $this->visits),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
