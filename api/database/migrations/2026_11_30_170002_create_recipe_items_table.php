<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('recipe_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('recipe_id')
                ->constrained('recipes')->cascadeOnUpdate()->cascadeOnDelete();
            $table->foreignId('inventory_item_id')
                ->constrained('inventory_items')->cascadeOnUpdate()->restrictOnDelete();
            $table->decimal('qty', 14, 3)->default(0);
            $table->string('uom', 10);
            $table->decimal('wastage_pct', 5, 2)->default(0);
            $table->timestamps();

            $table->index(['recipe_id', 'inventory_item_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('recipe_items');
    }
};
