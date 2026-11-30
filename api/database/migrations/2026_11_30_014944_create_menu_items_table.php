<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('menu_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->constrained('menu_categories')->cascadeOnUpdate()->restrictOnDelete();
            $table->string('name', 120);
            $table->text('description')->nullable();
            $table->unsignedInteger('price'); // rupiah, tanpa desimal
            $table->string('image')->nullable();
            $table->boolean('is_available')->default(true);
            $table->boolean('is_bestseller')->default(false);
            $table->timestamps();

            $table->index(['category_id', 'is_available']);
            $table->unique(['name', 'category_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('menu_items');
    }
};
