<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->foreignId('split_id')->nullable()->after('order_id')
                ->constrained('order_splits')->nullOnDelete();
            $table->string('guest_label', 40)->nullable()->after('reference');
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('split_id');
            $table->dropColumn('guest_label');
        });
    }
};
