<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('channel', 10)->default('pos')->after('type'); // pos | waiter | qr | online
            // customers belum ada di gelombang ini → kolom tanpa FK, index saja.
            $table->unsignedBigInteger('customer_id')->nullable()->after('customer_name');
            $table->foreignId('table_session_id')->nullable()->after('table_id')
                ->constrained('table_sessions')->nullOnDelete();
            $table->foreignId('parent_order_id')->nullable()->after('table_session_id')
                ->constrained('orders')->nullOnDelete();
            $table->foreignId('split_from_order_id')->nullable()->after('parent_order_id')
                ->constrained('orders')->nullOnDelete();
            $table->string('source_token', 64)->nullable()->after('plate_number');
            $table->unsignedBigInteger('deposit_amount')->default(0)->after('grand_total');

            $table->index('customer_id');
            $table->unique('source_token');
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropUnique(['source_token']);
            $table->dropIndex(['customer_id']);
            $table->dropConstrainedForeignId('split_from_order_id');
            $table->dropConstrainedForeignId('parent_order_id');
            $table->dropConstrainedForeignId('table_session_id');
            $table->dropColumn(['channel', 'customer_id', 'source_token', 'deposit_amount']);
        });
    }
};
