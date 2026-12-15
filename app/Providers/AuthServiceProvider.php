<?php

namespace App\Providers;

use App\Models\DbProducts;
use App\Models\Promotion;
use App\Models\User;
use App\Policies\DbProductsPolicy;
use App\Policies\PromotionPolicy;
use App\Policies\UserPolicy;
use Illuminate\Foundation\Support\Providers\AuthServiceProvider as ServiceProvider;
use Illuminate\Support\Facades\Gate;

class AuthServiceProvider extends ServiceProvider
{
    /**
     * The model to policy mappings for the application.
     *
     * @var array<class-string, class-string>
     */
    protected $policies = [
        DbProducts::class => DbProductsPolicy::class,
        User::class => UserPolicy::class,
        Promotion::class => PromotionPolicy::class,
    ];

    /**
     * Register any authentication / authorization services.
     */
    public function boot(): void
    {
        Gate::define('manage-products', function ($user) {
            // Par défaut, on autorise tous les utilisateurs authentifiés
            return true;
        });
    }
}
