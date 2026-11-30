<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inventory_item_uoms', function (Blueprint $table) {
            $table->id();
            $table->foreignId('item_id')->constrained('inventory_items')->cascadeOnDelete();
            $table->string('uom', 10);
            $table->decimal('factor', 12, 3)->default(1);
            $table->boolean('is_base')->default(false);
            $table->timestamps();

            $table->unique(['item_id', 'uom']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_item_uoms');
    }
};
