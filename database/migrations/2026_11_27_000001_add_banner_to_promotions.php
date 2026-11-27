<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('promotions', function (Blueprint $table): void {
            // Path on the public disk, inside the responsible user's "offres" media folder.
            $table->string('banner_path')->nullable()->after('show_coupons');
        });
    }

    public function down(): void
    {
        Schema::table('promotions', fn (Blueprint $table) => $table->dropColumn('banner_path'));
    }
};
