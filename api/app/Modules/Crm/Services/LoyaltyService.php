<?php

namespace App\Modules\Crm\Services;

use App\Models\User;
use App\Modules\Crm\Models\Customer;
use App\Modules\Crm\Models\LoyaltyLedger;
use App\Modules\Pos\Models\Order;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class LoyaltyService
{
    public function __construct(private readonly SettingService $settings)
    {
    }

    /**
     * Earn poin saat order lunas. Idempoten per (customer, order) untuk type earn.
     * poin = floor(grand_total × loyalty.earn_per_rupiah), default 1x.
     */
    public function earn(Customer $customer, Order $order, ?User $user = null): LoyaltyLedger
    {
        return DB::transaction(function () use ($customer, $order, $user) {
            $customer = Customer::query()->lockForUpdate()->findOrFail($customer->id);
            $order = Order::query()->findOrFail($order->id);

            $existing = LoyaltyLedger::query()
                ->where('customer_id', $customer->id)
                ->where('order_id', $order->id)
                ->where('type', LoyaltyLedger::TYPE_EARN)
                ->first();

            if ($existing) {
                return $existing;
            }

            $rate = (float) $this->settings->get('loyalty.earn_per_rupiah', 1);
            $points = (int) floor(((int) $order->grand_total) * $rate);

            $balance = (int) $customer->loyalty_points + $points;

            $ledger = LoyaltyLedger::create([
                'customer_id' => $customer->id,
                'order_id' => $order->id,
                'type' => LoyaltyLedger::TYPE_EARN,
                'points' => $points,
                'balance_after' => $balance,
                'note' => 'Earn dari order '.$order->code,
                'user_id' => $user?->id,
            ]);

            $customer->update(['loyalty_points' => $balance]);

            return $ledger;
        });
    }

    /**
     * Tukar poin menjadi diskon. Validasi saldo & minimal tukar.
     *
     * @return array{points:int,value:int,balance_after:int,ledger:LoyaltyLedger}
     */
    public function redeem(Customer $customer, int $points, Order $order, ?User $user = null): array
    {
        if ($points <= 0) {
            throw ValidationException::withMessages(['points' => 'Poin harus lebih dari 0.']);
        }

        return DB::transaction(function () use ($customer, $points, $order, $user) {
            $customer = Customer::query()->lockForUpdate()->findOrFail($customer->id);
            $order = Order::query()->findOrFail($order->id);

            $minRedeem = (int) $this->settings->get('loyalty.min_redeem');

            if ($points < $minRedeem) {
                throw ValidationException::withMessages([
                    'points' => "Minimal tukar poin adalah {$minRedeem}.",
                ]);
            }

            if ($points > (int) $customer->loyalty_points) {
                throw ValidationException::withMessages([
                    'points' => 'Saldo poin tidak cukup.',
                ]);
            }

            $rate = (int) $this->settings->get('loyalty.redeem_per_point', 1);
            $value = $points * $rate;
            $balance = (int) $customer->loyalty_points - $points;

            $ledger = LoyaltyLedger::create([
                'customer_id' => $customer->id,
                'order_id' => $order->id,
                'type' => LoyaltyLedger::TYPE_REDEEM,
                'points' => -$points,
                'balance_after' => $balance,
                'note' => 'Redeem untuk order '.$order->code,
                'user_id' => $user?->id,
            ]);

            $customer->update(['loyalty_points' => $balance]);

            return [
                'points' => $points,
                'value' => $value,
                'balance_after' => $balance,
                'ledger' => $ledger,
            ];
        });
    }
}
