<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reservations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->string('customer_name', 100);
            $table->string('phone', 30);
            $table->unsignedSmallInteger('pax')->default(1);
            $table->timestamp('slot_start');
            $table->timestamp('slot_end');
            $table->string('status', 12)->default('pending'); // pending|confirmed|seated|no_show|cancelled
            $table->unsignedBigInteger('deposit_required')->default(0);
            $table->unsignedBigInteger('deposit_paid')->default(0);
            $table->foreignId('order_id')->nullable()->constrained('orders')->nullOnDelete();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['branch_id', 'slot_start', 'phone']);
            $table->index(['branch_id', 'slot_start', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reservations');
    }
};
