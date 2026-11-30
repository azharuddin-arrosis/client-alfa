<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->json('variant_summary')->nullable()->after('note');
            $table->unsignedBigInteger('variants_total')->default(0)->after('variant_summary');
            $table->foreignId('parent_item_id')->nullable()->after('order_id')
                ->constrained('order_items')->nullOnDelete();
            $table->unsignedTinyInteger('seat_no')->nullable()->after('qty');
            $table->foreignId('split_id')->nullable()->after('parent_item_id')
                ->constrained('order_splits')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->dropConstrainedForeignId('split_id');
            $table->dropConstrainedForeignId('parent_item_id');
            $table->dropColumn(['variant_summary', 'variants_total', 'seat_no']);
        });
    }
};
