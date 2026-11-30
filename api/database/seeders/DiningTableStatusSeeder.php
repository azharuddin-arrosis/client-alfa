<?php

namespace Database\Seeders;

use App\Modules\Branch\Models\Branch;
use App\Modules\Branch\Models\DiningTable;
use Illuminate\Database\Seeder;

/**
 * Isi status meja realistis untuk CBG-01 (denah lantai).
 * Idempoten: hanya menyentuh meja yang sudah ada di cabang tersebut.
 */
class DiningTableStatusSeeder extends Seeder
{
    public function run(): void
    {
        $branch = Branch::withoutGlobalScopes()->where('code', 'CBG-01')->first();

        if (! $branch) {
            $this->command?->warn('CBG-01 tidak ditemukan, seeder status meja dilewati.');

            return;
        }

        $tables = DiningTable::query()
            ->where('branch_id', $branch->id)
            ->orderBy('code')
            ->get();

        if ($tables->isEmpty()) {
            $this->command?->warn('Belum ada meja di CBG-01, jalankan seeder denah meja dulu.');

            return;
        }

        // Pola tetap supaya deterministik: sebagian terisi, satu bill printed, beberapa kotor.
        $cycle = ['occupied', 'occupied', 'available', 'dirty', 'occupied', 'available', 'bill_printed', 'dirty'];

        foreach ($tables as $index => $table) {
            $status = $cycle[$index % count($cycle)];
            $pax = 0;

            if (in_array($status, ['occupied', 'bill_printed'], true)) {
                $pax = min($table->capacity, max(1, (int) round($table->capacity * 0.7)));
            }

            $table->forceFill([
                'status' => $status,
                'pax' => $pax,
                'occupied_at' => $pax > 0 ? now()->subMinutes(10 + $index * 7) : null,
                'current_order_id' => null,
            ])->save();
        }

        $this->command?->info("Status {$tables->count()} meja CBG-01 diperbarui.");
    }
}
