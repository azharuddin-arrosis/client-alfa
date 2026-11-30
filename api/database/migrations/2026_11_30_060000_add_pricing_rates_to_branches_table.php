<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('branches', function (Blueprint $table) {
            $table->decimal('service_rate', 5, 2)->default(5.00)->after('timezone');
            $table->decimal('tax_rate', 5, 2)->default(10.00)->after('service_rate');
            $table->string('tax_label', 20)->default('PB1')->after('tax_rate');
            $table->boolean('tax_included')->default(false)->after('tax_label');
        });
    }

    public function down(): void
    {
        Schema::table('branches', function (Blueprint $table) {
            $table->dropColumn(['service_rate', 'tax_rate', 'tax_label', 'tax_included']);
        });
    }
};
