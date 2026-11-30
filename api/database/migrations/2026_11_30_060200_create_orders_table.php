<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->string('code', 30)->unique();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('shift_id')->nullable()->constrained('shifts')->nullOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('table_id')->nullable()->constrained('dining_tables')->nullOnDelete();
            $table->string('type', 20)->default('dine_in');
            $table->unsignedSmallInteger('guest_count')->default(1);
            $table->string('customer_name', 100)->nullable();
            $table->string('address', 200)->nullable();
            $table->string('plate_number', 20)->nullable();
            $table->timestamp('scheduled_at')->nullable();
            $table->string('status', 12)->default('open'); // open | paid | void
            $table->unsignedBigInteger('subtotal')->default(0);
            $table->unsignedBigInteger('discount_total')->default(0);
            $table->unsignedBigInteger('service_total')->default(0);
            $table->unsignedBigInteger('tax_total')->default(0);
            $table->unsignedBigInteger('rounding_total')->default(0);
            $table->unsignedBigInteger('grand_total')->default(0);
            $table->timestamp('paid_at')->nullable();
            $table->timestamp('voided_at')->nullable();
            $table->string('void_reason', 200)->nullable();
            $table->timestamps();

            $table->index(['branch_id', 'status', 'paid_at']);
        });

        Schema::create('order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained('orders')->cascadeOnDelete();
            $table->foreignId('menu_item_id')->nullable()->constrained('menu_items')->nullOnDelete();
            $table->string('name', 120);
            $table->unsignedBigInteger('unit_price');
            $table->unsignedBigInteger('base_price');
            $table->unsignedSmallInteger('qty')->default(1);
            $table->unsignedBigInteger('line_total');
            $table->unsignedBigInteger('discount_total')->default(0);
            $table->string('note', 200)->nullable();
            $table->timestamps();
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained('orders')->cascadeOnDelete();
            $table->string('method', 20); // tunai | qris | edc | ewallet
            $table->unsignedBigInteger('amount');
            $table->unsignedBigInteger('tendered')->nullable();
            $table->unsignedBigInteger('change_amount')->default(0);
            $table->string('reference', 100)->nullable();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->timestamp('paid_at');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
        Schema::dropIfExists('order_items');
        Schema::dropIfExists('orders');
    }
};
