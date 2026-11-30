<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('order_splits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained('orders')->cascadeOnDelete();
            $table->string('label', 60);
            $table->string('type', 10); // item | seat | custom
            $table->unsignedBigInteger('amount');
            $table->unsignedBigInteger('paid_total')->default(0);
            $table->string('status', 10)->default('open'); // open | paid
            $table->timestamps();

            $table->index(['order_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_splits');
    }
};
