<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('menu_items', function (Blueprint $table) {
            $table->string('promo_type', 10)->nullable()->after('price'); // percent | nominal
            $table->unsignedInteger('promo_value')->nullable()->after('promo_type');
            $table->string('promo_label', 60)->nullable()->after('promo_value');
            $table->date('promo_start')->nullable()->after('promo_label');
            $table->date('promo_end')->nullable()->after('promo_start');
        });
    }

    public function down(): void
    {
        Schema::table('menu_items', function (Blueprint $table) {
            $table->dropColumn(['promo_type', 'promo_value', 'promo_label', 'promo_start', 'promo_end']);
        });
    }
};
