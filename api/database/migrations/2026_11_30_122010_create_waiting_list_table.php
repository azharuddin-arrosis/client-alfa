<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('waiting_list', function (Blueprint $table) {
            $table->id();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->string('name', 100);
            $table->string('phone', 30);
            $table->unsignedSmallInteger('pax')->default(1);
            $table->string('status', 12)->default('waiting'); // waiting|notified|seated|cancelled
            $table->timestamp('joined_at');
            $table->timestamp('notified_at')->nullable();
            $table->text('note')->nullable();
            $table->timestamps();

            $table->index(['branch_id', 'status', 'joined_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('waiting_list');
    }
};
