<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('recipes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('menu_item_id')->unique()
                ->constrained('menu_items')->cascadeOnUpdate()->cascadeOnDelete();
            $table->string('name', 120);
            $table->decimal('yield_qty', 14, 3)->default(1);
            $table->string('yield_uom', 10)->default('porsi');
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index('is_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('recipes');
    }
};
