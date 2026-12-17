<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Dashboard : agencement prédéfini de chaque rôle et rôle minimum de chaque type de widget,
    // réglés par les dev depuis le dashboard (voir _docs/dashboard-widgets.md).
    public function up(): void
    {
        Schema::create('dashboard_presets', function (Blueprint $table) {
            $table->id();
            $table->string('role', 32)->unique();
            $table->json('widgets');
            $table->timestamps();
        });

        Schema::create('dashboard_widget_roles', function (Blueprint $table) {
            $table->id();
            $table->string('type', 64)->unique();
            // null : visible par tous, même si le code prévoit un rôle minimum par défaut.
            $table->string('min_role', 32)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('dashboard_widget_roles');
        Schema::dropIfExists('dashboard_presets');
    }
};
