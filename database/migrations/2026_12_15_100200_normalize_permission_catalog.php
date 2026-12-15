<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

/**
 * One naming scheme (domain.action[.scope]) and only the permissions the code checks.
 *
 * Every holder (role or user) of an old name receives its replacements, so that
 * nobody gains or loses a right through the renaming; the old names are then deleted.
 * Snapshot of App\Support\PermissionCatalog at this date: the class may evolve, this must not.
 */
return new class extends Migration
{
    private const CATALOG = [
        'users.view.branch', 'users.view.all',
        'users.create.branch', 'users.create.all', 'users.create.children',
        'users.update.branch', 'users.update.all',
        'users.delete.branch', 'users.delete.all',
        'users.move.branch', 'users.move.all',
        'users.assign_roles.branch', 'users.assign_roles.all',
        'users.assign_permissions.branch', 'users.assign_permissions.all',
        'users.impersonate.branch', 'users.impersonate.all',
        'users.databases.assign',
        'db_products.create', 'db_products.manage.own', 'db_products.manage.all',
        'db_products.billing.manage_sellers', 'db_products.billing.delegate_manage',
        'products.update', 'products.delete', 'products.import', 'products.export',
        'products.categories.manage',
        'orders.view.branch', 'orders.view.all', 'orders.discount', 'orders.delete.uninvoiced',
        'promotions.view', 'promotions.manage', 'promotions.manage.all',
        'media.upload', 'media.rename', 'media.delete',
        'features.preview',
    ];

    /**
     * Old name => names granted instead (what the old name allowed, explicitly).
     */
    private const REPLACEMENTS = [
        // Legacy user rights: the code expanded them into these scoped rights.
        'manage users' => [
            'users.view.branch', 'users.create.branch', 'users.update.branch', 'users.delete.branch',
            'users.assign_roles.branch', 'users.assign_permissions.branch', 'users.databases.assign',
        ],
        'create clients' => ['users.view.branch', 'users.create.branch', 'users.create.children', 'users.databases.assign'],
        'create suppliers' => ['users.view.branch', 'users.create.branch'],
        'create commercials' => ['users.view.branch', 'users.create.branch'],
        'create guests' => ['users.view.branch', 'users.create.branch'],
        'create adminstrators' => ['users.view.branch', 'users.create.branch'],
        'link commercials clients' => ['users.view.branch', 'users.databases.assign'],
        'link commercials suppliers' => ['users.view.branch'],

        // Product databases.
        'users.db_products.access' => ['users.databases.assign'],
        'users.db_products.manage.his' => ['db_products.manage.own', 'db_products.create', 'users.databases.assign'],
        'users.db_products.manage.all' => ['db_products.manage.all', 'db_products.create', 'users.databases.assign'],

        // Plain renames.
        'edit products' => ['products.update'],
        'delete products' => ['products.delete'],
        'import products' => ['products.import'],
        'export products' => ['products.export'],
        'manage categories' => ['products.categories.manage'],
        'order.remise' => ['orders.discount'],
        'promo.view' => ['promotions.view'],
        'promo.manage' => ['promotions.manage'],
        'promo.manage.all' => ['promotions.manage.all'],
        'preview' => ['features.preview'],
    ];

    /**
     * Rights a role must hold whatever the database said (RoleSeeder intent).
     */
    private const ROLE_GRANTS = [
        'commercial' => ['db_products.manage.own', 'db_products.create', 'users.databases.assign'],
        'supplier' => ['db_products.manage.own', 'db_products.create', 'users.databases.assign'],
    ];

    public function up(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $now = now();

        foreach (self::CATALOG as $name) {
            DB::table('permissions')->insertOrIgnore([
                'name' => $name, 'guard_name' => 'web', 'created_at' => $now, 'updated_at' => $now,
            ]);
        }
        $ids = DB::table('permissions')->where('guard_name', 'web')->pluck('id', 'name');

        foreach (self::REPLACEMENTS as $old => $replacements) {
            if (! isset($ids[$old])) {
                continue;
            }
            foreach ($replacements as $new) {
                $this->copyHolders((int) $ids[$old], (int) $ids[$new]);
            }
        }

        $roles = DB::table('roles')->where('guard_name', 'web')->pluck('id', 'name');
        foreach (self::ROLE_GRANTS as $role => $names) {
            if (isset($roles[$role])) {
                foreach ($names as $name) {
                    DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $ids[$name], 'role_id' => $roles[$role]]);
                }
            }
        }
        // admin and dev hold the whole catalogue; admin does not see features in preview.
        foreach (['dev', 'admin'] as $role) {
            if (! isset($roles[$role])) {
                continue;
            }
            foreach (self::CATALOG as $name) {
                if ($role === 'admin' && $name === 'features.preview') {
                    continue;
                }
                DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $ids[$name], 'role_id' => $roles[$role]]);
            }
        }

        // Anything outside the catalogue is checked nowhere: drop it with its assignments.
        $obsolete = DB::table('permissions')->whereNotIn('name', self::CATALOG)->pluck('id');
        DB::table('role_has_permissions')->whereIn('permission_id', $obsolete)->delete();
        DB::table('model_has_permissions')->whereIn('permission_id', $obsolete)->delete();
        DB::table('permissions')->whereIn('id', $obsolete)->delete();

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        // Irreversible: the old names were ambiguous or unused. Restore a backup if needed.
    }

    private function copyHolders(int $from, int $to): void
    {
        foreach (DB::table('role_has_permissions')->where('permission_id', $from)->pluck('role_id') as $roleId) {
            DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $to, 'role_id' => $roleId]);
        }

        $models = DB::table('model_has_permissions')->where('permission_id', $from)->get(['model_type', 'model_id']);
        foreach ($models as $model) {
            DB::table('model_has_permissions')->insertOrIgnore([
                'permission_id' => $to, 'model_type' => $model->model_type, 'model_id' => $model->model_id,
            ]);
        }
    }
};
