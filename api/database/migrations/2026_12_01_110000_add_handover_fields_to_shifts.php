<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('shifts', function (Blueprint $table) {
            $table->bigInteger('deposit_amount')->default(0)->after('difference');
            $table->bigInteger('left_cash')->default(0)->after('deposit_amount');
            $table->foreignId('handover_to')->nullable()->after('left_cash')->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('shifts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('handover_to');
            $table->dropColumn(['deposit_amount', 'left_cash']);
        });
    }
};
