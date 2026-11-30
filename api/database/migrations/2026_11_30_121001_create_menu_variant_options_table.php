<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('menu_variant_options', function (Blueprint $table) {
            $table->id();
            $table->foreignId('group_id')->constrained('menu_variant_groups')->cascadeOnDelete();
            $table->string('name', 60);
            $table->integer('price_delta')->default(0);
            $table->boolean('is_default')->default(false);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['group_id', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('menu_variant_options');
    }
};
