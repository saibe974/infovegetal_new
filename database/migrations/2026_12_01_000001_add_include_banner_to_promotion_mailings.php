<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('promotion_mailings', function (Blueprint $table): void {
            $table->boolean('include_banner')->default(false)->after('cta_url');
        });
    }

    public function down(): void
    {
        Schema::table('promotion_mailings', function (Blueprint $table): void {
            $table->dropColumn('include_banner');
        });
    }
};
