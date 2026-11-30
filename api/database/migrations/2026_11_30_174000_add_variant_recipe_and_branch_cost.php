<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Resep terpisah per varian (null = resep dasar menu)
        Schema::table('recipes', function (Blueprint $table) {
            $table->foreignId('variant_option_id')
                ->nullable()
                ->after('menu_item_id')
                ->constrained('menu_variant_options')
                ->cascadeOnDelete();
            $table->unique(['menu_item_id', 'variant_option_id']);
        });

        // HPP per cabang: harga rata-rata bahan bisa beda tiap cabang
        Schema::create('inventory_item_costs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('inventory_item_id')->constrained('inventory_items')->cascadeOnDelete();
            $table->unsignedInteger('average_cost')->default(0);
            $table->timestamps();
            $table->unique(['branch_id', 'inventory_item_id']);
        });

        // Idempotensi potong stok per order
        Schema::create('stock_deductions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->unique()->constrained('orders')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->string('status', 12)->default('done'); // done | failed
            $table->json('lines')->nullable();
            $table->string('note', 200)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_deductions');
        Schema::dropIfExists('inventory_item_costs');

        Schema::table('recipes', function (Blueprint $table) {
            $table->dropUnique(['menu_item_id', 'variant_option_id']);
            $table->dropConstrainedForeignId('variant_option_id');
        });
    }
};
