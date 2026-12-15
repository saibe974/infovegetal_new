<?php

namespace Database\Seeders;

use App\Support\PermissionCatalog;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RoleSeeder extends Seeder
{
    public function run(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach (PermissionCatalog::names() as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }

        foreach (['dev', 'admin', 'commercial', 'supplier', 'client', 'guest'] as $role) {
            Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']);
        }

        Role::findByName('dev')->syncPermissions(PermissionCatalog::names());
        Role::findByName('admin')->syncPermissions(
            array_values(array_diff(PermissionCatalog::names(), ['features.preview']))
        );

        // Commercial: his branch of users and the databases he owns or invoices.
        Role::findByName('commercial')->syncPermissions([
            'users.view.branch',
            'users.create.branch',
            'users.create.children',
            'users.update.branch',
            'users.delete.branch',
            'users.assign_roles.branch',
            'users.assign_permissions.branch',
            'users.databases.assign',
            'db_products.create',
            'db_products.manage.own',
            'db_products.billing.manage_sellers',
            'products.update',
            'products.delete',
            'products.import',
            'products.export',
            'products.categories.manage',
            'promotions.view',
            'promotions.manage',
        ]);

        // Supplier: his products and the sellers of his databases.
        Role::findByName('supplier')->syncPermissions([
            'users.view.branch',
            'users.create.branch',
            'users.update.branch',
            'users.delete.branch',
            'users.assign_roles.branch',
            'users.assign_permissions.branch',
            'users.databases.assign',
            'db_products.create',
            'db_products.manage.own',
            'db_products.billing.manage_sellers',
            'db_products.billing.delegate_manage',
            'products.update',
            'products.delete',
            'products.import',
            'products.export',
            'products.categories.manage',
        ]);

        // Client and guest may create guests under themselves.
        Role::findByName('client')->syncPermissions(['users.view.branch', 'users.create.branch']);
        Role::findByName('guest')->syncPermissions(['users.view.branch', 'users.create.branch']);

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
