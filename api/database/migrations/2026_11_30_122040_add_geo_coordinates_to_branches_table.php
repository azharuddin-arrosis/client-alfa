<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Koordinat cabang dipakai untuk validasi absensi GPS.
 * Additive + guarded supaya tidak bentrok bila cabang sudah punya kolom geo.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('branches', 'lat')) {
            Schema::table('branches', function (Blueprint $table) {
                $table->decimal('lat', 10, 7)->nullable()->after('timezone');
            });
        }

        if (! Schema::hasColumn('branches', 'lng')) {
            Schema::table('branches', function (Blueprint $table) {
                $table->decimal('lng', 10, 7)->nullable()->after('lat');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('branches', 'lng')) {
            Schema::table('branches', function (Blueprint $table) {
                $table->dropColumn('lng');
            });
        }

        if (Schema::hasColumn('branches', 'lat')) {
            Schema::table('branches', function (Blueprint $table) {
                $table->dropColumn('lat');
            });
        }
    }
};
