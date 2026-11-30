<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->string('kitchen_status', 12)->default('queued')->after('note'); // queued | cooking | ready | served
            $table->string('station', 12)->default('kitchen')->after('kitchen_status'); // kitchen | bar
            $table->timestamp('started_at')->nullable()->after('station');
            $table->timestamp('ready_at')->nullable()->after('started_at');

            $table->index(['kitchen_status', 'station']);
        });
    }

    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->dropIndex(['kitchen_status', 'station']);
            $table->dropColumn(['kitchen_status', 'station', 'started_at', 'ready_at']);
        });
    }
};
