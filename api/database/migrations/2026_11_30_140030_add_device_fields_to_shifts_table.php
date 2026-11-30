<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('shifts', function (Blueprint $table) {
            $table->foreignId('device_id')->nullable()->after('branch_id')->constrained('pos_devices')->nullOnDelete();
            $table->foreignId('handover_from_shift_id')->nullable()->after('device_id')->constrained('shifts')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('shifts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('handover_from_shift_id');
            $table->dropConstrainedForeignId('device_id');
        });
    }
};
