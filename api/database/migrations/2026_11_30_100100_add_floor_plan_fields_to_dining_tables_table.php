<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('dining_tables', function (Blueprint $table) {
            $table->string('status', 15)->default('available')->after('is_active'); // available | occupied | bill_printed | dirty
            $table->foreignId('current_order_id')->nullable()->after('status')
                ->constrained('orders')->nullOnDelete();
            $table->timestamp('occupied_at')->nullable()->after('current_order_id');
            $table->unsignedSmallInteger('pax')->default(0)->after('occupied_at');

            $table->index(['branch_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::table('dining_tables', function (Blueprint $table) {
            $table->dropIndex(['branch_id', 'status']);
            $table->dropConstrainedForeignId('current_order_id');
            $table->dropColumn(['status', 'occupied_at', 'pax']);
        });
    }
};
