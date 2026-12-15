<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Owners of a product database: they may delete it and choose its other owners.
    public function up(): void
    {
        Schema::create('db_product_owner', function (Blueprint $table) {
            $table->id();
            $table->foreignId('db_product_id')->constrained('db_products')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['db_product_id', 'user_id']);
            $table->index('user_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('db_product_owner');
    }
};
