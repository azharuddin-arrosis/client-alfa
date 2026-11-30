<?php

namespace App\Modules\Inventory\Services;

use App\Models\User;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Models\StockLevel;
use App\Modules\Inventory\Models\StockMutation;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Single entry point for stock changes. Mutations are append-only events;
 * stock_levels is the running total kept in sync inside the same transaction.
 */
class StockService
{
    private const SCALE = 3;

    /**
     * @param  string|int|float  $qtyDelta  signed delta in base UoM
     * @param  bool  $allowNegative  true for sales stock_out (oversell allowed)
     */
    public function mutate(
        Warehouse $warehouse,
        InventoryItem $item,
        string $type,
        string|int|float $qtyDelta,
        int $unitCost = 0,
        ?Model $reference = null,
        ?string $note = null,
        ?User $user = null,
        bool $allowNegative = false,
    ): StockMutation {
        $delta = $this->normalize($qtyDelta);

        return DB::transaction(function () use ($warehouse, $item, $type, $delta, $unitCost, $reference, $note, $user, $allowNegative) {
            $level = StockLevel::query()
                ->where('warehouse_id', $warehouse->id)
                ->where('item_id', $item->id)
                ->lockForUpdate()
                ->first();

            if (! $level) {
                // ponytail: create-then-lock; unique(warehouse_id,item_id) backs it. Two concurrent
                // first-time mutations can collide -> retry at caller if throughput ever matters.
                $level = StockLevel::create([
                    'warehouse_id' => $warehouse->id,
                    'item_id' => $item->id,
                    'qty' => 0,
                ]);
            }

            $before = $this->normalize($level->qty);
            $after = bcadd($before, $delta, self::SCALE);

            if (bccomp($after, '0', self::SCALE) < 0 && ! $allowNegative) {
                throw ValidationException::withMessages([
                    'qty' => ["Stok {$item->name} tidak cukup. Tersedia {$before} {$item->base_uom}."],
                ]);
            }

            $level->qty = $after;
            $level->save();

            return StockMutation::create([
                'warehouse_id' => $warehouse->id,
                'item_id' => $item->id,
                'type' => $type,
                'qty' => $delta,
                'qty_before' => $before,
                'qty_after' => $after,
                'unit_cost' => $unitCost,
                'reference_type' => $reference?->getMorphClass(),
                'reference_id' => $reference?->getKey(),
                'note' => $note,
                'user_id' => $user?->id,
                'occurred_at' => now(),
            ]);
        });
    }

    /**
     * Convert a quantity expressed in a configured UoM to the item's base UoM.
     */
    public function convertToBase(InventoryItem $item, string $uom, string|int|float $qty): string
    {
        $qty = $this->normalize($qty);

        if ($uom === $item->base_uom) {
            return $qty;
        }

        $row = $item->uoms()->where('uom', $uom)->first();

        if (! $row) {
            throw ValidationException::withMessages([
                'uom' => ["UoM {$uom} tidak dikenal untuk item {$item->code}."],
            ]);
        }

        return bcmul($qty, $this->normalize($row->factor), self::SCALE);
    }

    public function currentQty(Warehouse $warehouse, InventoryItem $item): string
    {
        $qty = StockLevel::query()
            ->where('warehouse_id', $warehouse->id)
            ->where('item_id', $item->id)
            ->value('qty');

        return $this->normalize($qty ?? 0);
    }

    private function normalize(string|int|float|null $value): string
    {
        return bcadd((string) ($value ?? 0), '0', self::SCALE);
    }
}
