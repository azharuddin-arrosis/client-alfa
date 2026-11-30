<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attendances', function (Blueprint $table) {
            $table->id();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('type', 3); // in|out
            $table->string('method', 5); // pin|qr|gps
            $table->timestamp('at');
            $table->decimal('lat', 10, 7)->nullable();
            $table->decimal('lng', 10, 7)->nullable();
            $table->decimal('accuracy', 8, 2)->nullable();
            $table->string('device', 100)->nullable();
            $table->string('source_ref', 100)->nullable();
            $table->timestamp('created_at')->nullable();

            $table->index(['branch_id', 'at']);
            $table->index(['user_id', 'at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attendances');
    }
};
