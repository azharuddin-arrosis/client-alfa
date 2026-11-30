<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->string('deposit_method', 20)->nullable()->after('deposit_paid');
            $table->timestamp('deposit_paid_at')->nullable()->after('deposit_method');
            $table->timestamp('deposit_refunded_at')->nullable()->after('deposit_paid_at');
            $table->string('deposit_reference', 100)->nullable()->after('deposit_refunded_at');
        });
    }

    public function down(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->dropColumn(['deposit_method', 'deposit_paid_at', 'deposit_refunded_at', 'deposit_reference']);
        });
    }
};
