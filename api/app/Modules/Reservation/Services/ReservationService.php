<?php

namespace App\Modules\Reservation\Services;

use App\Modules\Reservation\Models\Reservation;
use App\Modules\Reservation\Models\WaitingList;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

class ReservationService
{
    public function __construct(private readonly WhatsAppNotifier $wa)
    {
    }

    /**
     * Buat reservasi: hitung slot_end, cek kapasitas slot, dan deposit.
     *
     * @param  array{branch_id:int, customer_name:string, phone:string, pax:int, slot_start:string, notes?:string|null, estimated_amount?:int|null}  $data
     */
    public function create(array $data, ?int $createdBy = null): Reservation
    {
        $branchId = (int) $data['branch_id'];
        $pax = max(1, (int) $data['pax']);
        $start = Carbon::parse($data['slot_start']);
        $end = $start->copy()->addMinutes($this->slotMinutes());

        $this->assertSlotAvailable($branchId, $start, $end, $pax);

        $exists = Reservation::query()
            ->where('branch_id', $branchId)
            ->where('phone', $data['phone'])
            ->where('slot_start', $start)
            ->whereNotIn('status', ['cancelled'])
            ->exists();

        if ($exists) {
            throw ValidationException::withMessages([
                'slot_start' => ['Sudah ada reservasi untuk nomor ini pada slot tersebut.'],
            ]);
        }

        $estimate = (int) ($data['estimated_amount'] ?? ($pax * $this->avgSpendPerPax()));
        $deposit = (int) round($estimate * $this->depositPct() / 100);

        return Reservation::create([
            'branch_id' => $branchId,
            'customer_name' => $data['customer_name'],
            'phone' => $data['phone'],
            'pax' => $pax,
            'slot_start' => $start,
            'slot_end' => $end,
            'status' => 'pending',
            'deposit_required' => $deposit,
            'deposit_paid' => 0,
            'notes' => $data['notes'] ?? null,
            'created_by' => $createdBy,
        ]);
    }

    public function confirm(Reservation $reservation, int $depositPaid): Reservation
    {
        if ($depositPaid < $reservation->deposit_required) {
            throw ValidationException::withMessages([
                'deposit_paid' => [
                    'Deposit kurang dari minimum Rp '.number_format($reservation->deposit_required, 0, ',', '.').'.',
                ],
            ]);
        }

        $reservation->update([
            'deposit_paid' => $depositPaid,
            'status' => 'confirmed',
        ]);

        return $reservation;
    }

    /**
     * Catat pembayaran deposit (tunai/QRIS/transfer) — belum lewat payment gateway.
     *
     * @param  array{amount:int,method:string,reference?:string|null}  $data
     */
    public function payDeposit(Reservation $reservation, array $data): Reservation
    {
        $amount = (int) $data['amount'];
        $paid = (int) $reservation->deposit_paid + $amount;

        if ($paid > (int) $reservation->deposit_required) {
            throw ValidationException::withMessages([
                'amount' => ['Deposit melebihi kewajiban Rp '.number_format($reservation->deposit_required, 0, ',', '.').'.'],
            ]);
        }

        $reservation->update([
            'deposit_paid' => $paid,
            'deposit_method' => $data['method'],
            'deposit_reference' => $data['reference'] ?? null,
            'deposit_paid_at' => now(),
            'status' => $paid >= (int) $reservation->deposit_required && $reservation->status === 'pending'
                ? 'confirmed'
                : $reservation->status,
        ]);

        return $reservation->fresh();
    }

    /**
     * Refund deposit lalu batalkan reservasi.
     *
     * @param  array{reason?:string|null}  $data
     */
    public function refundDeposit(Reservation $reservation, array $data = []): Reservation
    {
        if ((int) $reservation->deposit_paid === 0) {
            throw ValidationException::withMessages([
                'deposit_paid' => ['Belum ada deposit yang dibayar.'],
            ]);
        }

        $reservation->update([
            'deposit_paid' => 0,
            'deposit_refunded_at' => now(),
            'status' => 'cancelled',
            'notes' => trim(($reservation->notes ? $reservation->notes.' · ' : '').'Refund deposit'.(($data['reason'] ?? null) ? ': '.$data['reason'] : '')),
        ]);

        return $reservation->fresh();
    }

    public function seat(Reservation $reservation): Reservation
    {
        $reservation->update(['status' => 'seated']);

        return $reservation;
    }

    public function cancel(Reservation $reservation): Reservation
    {
        $reservation->update(['status' => 'cancelled']);

        return $reservation;
    }

    public function addWaiting(array $data): WaitingList
    {
        return WaitingList::create([
            'branch_id' => (int) $data['branch_id'],
            'name' => $data['name'],
            'phone' => $data['phone'],
            'pax' => max(1, (int) $data['pax']),
            'status' => 'waiting',
            'joined_at' => now(),
            'note' => $data['note'] ?? null,
        ]);
    }

    /** @return array{entry:WaitingList,notification:array<string,mixed>} */
    public function notifyWaiting(WaitingList $entry): array
    {
        $notification = $this->wa->send(
            $entry->phone,
            "Halo {$entry->name}, meja Anda untuk {$entry->pax} orang sudah siap. Mohon menuju kasir/resepsionis.",
            ['branch_id' => $entry->branch_id, 'waiting_list_id' => $entry->id],
        );

        $entry->update([
            'status' => 'notified',
            'notified_at' => now(),
        ]);

        return ['entry' => $entry, 'notification' => $notification];
    }

    public function seatWaiting(WaitingList $entry): WaitingList
    {
        $entry->update(['status' => 'seated']);

        return $entry;
    }

    public function cancelWaiting(WaitingList $entry): WaitingList
    {
        $entry->update(['status' => 'cancelled']);

        return $entry;
    }

    private function assertSlotAvailable(int $branchId, CarbonInterface $start, CarbonInterface $end, int $pax): void
    {
        $bookedPax = (int) Reservation::query()
            ->where('branch_id', $branchId)
            ->whereNotIn('status', ['cancelled', 'no_show'])
            ->where('slot_start', '<', $end)
            ->where('slot_end', '>', $start)
            ->sum('pax');

        if ($bookedPax + $pax > $this->slotCapacity()) {
            throw ValidationException::withMessages([
                'slot_start' => ['Slot waktu penuh. Pilih slot lain atau masukkan ke waiting list.'],
            ]);
        }
    }

    private function slotMinutes(): int
    {
        return max(1, (int) $this->setting('reservation.slot_minutes', 90));
    }

    private function slotCapacity(): int
    {
        return max(1, (int) $this->setting('reservation.slot_capacity', 40));
    }

    private function depositPct(): int
    {
        return max(0, min(100, (int) $this->setting('reservation.deposit_pct', 20)));
    }

    private function avgSpendPerPax(): int
    {
        return max(0, (int) $this->setting('reservation.avg_spend_per_pax', 100000));
    }

    /**
     * Baca setting lewat CRM SettingService bila tersedia; jangan hard-depend.
     */
    private function setting(string $key, mixed $default): mixed
    {
        $class = 'App\\Modules\\Crm\\Services\\SettingService';

        if (! class_exists($class)) {
            return $default;
        }

        try {
            $value = app($class)->get($key, $default, null);
        } catch (\Throwable) {
            return $default;
        }

        return $this->normalize($value, $default);
    }

    private function normalize(mixed $value, mixed $default): mixed
    {
        if ($value === null) {
            return $default;
        }

        if (is_string($value)) {
            $decoded = json_decode($value, true);

            if (json_last_error() === JSON_ERROR_NONE) {
                return $decoded;
            }
        }

        return $value;
    }
}
