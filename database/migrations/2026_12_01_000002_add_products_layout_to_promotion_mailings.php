<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('promotion_mailings', function (Blueprint $table): void {
            // null = no products in the email, otherwise 'grid' or 'flex'.
            $table->string('products_layout', 8)->nullable()->after('include_banner');
        });
    }

    public function down(): void
    {
        Schema::table('promotion_mailings', function (Blueprint $table): void {
            $table->dropColumn('products_layout');
        });
    }
};
