<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Agencements nommés : plusieurs par rôle ; le plus ancien d'un rôle est son agencement par défaut.
    public function up(): void
    {
        Schema::table('dashboard_presets', function (Blueprint $table) {
            $table->string('name', 100)->default('')->after('role');
        });

        // Les agencements existants prennent le nom de leur rôle.
        foreach (DB::table('dashboard_presets')->get(['id', 'role']) as $preset) {
            DB::table('dashboard_presets')->where('id', $preset->id)->update(['name' => ucfirst($preset->role)]);
        }

        Schema::table('dashboard_presets', function (Blueprint $table) {
            $table->dropUnique(['role']);
            $table->unique(['role', 'name']);
        });
    }

    public function down(): void
    {
        // On ne garde que le plus ancien agencement de chaque rôle.
        $keep = DB::table('dashboard_presets')->selectRaw('MIN(id) as id')->groupBy('role')->pluck('id');
        DB::table('dashboard_presets')->whereNotIn('id', $keep)->delete();

        Schema::table('dashboard_presets', function (Blueprint $table) {
            $table->dropUnique(['role', 'name']);
            $table->unique('role');
            $table->dropColumn('name');
        });
    }
};
