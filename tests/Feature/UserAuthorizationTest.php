<?php

use App\Models\DbProducts;
use App\Models\User;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

// What the former "manage users" + "create clients" granted.
function branchManagerPermissions(): array
{
    return [
        'users.view.branch', 'users.create.branch', 'users.create.children', 'users.update.branch',
        'users.delete.branch', 'users.assign_roles.branch', 'users.assign_permissions.branch', 'users.databases.assign',
    ];
}

// What the former "create clients" granted.
function clientCreatorPermissions(): array
{
    return ['users.view.branch', 'users.create.branch', 'users.create.children', 'users.databases.assign'];
}

function createRoleWithPermissions(string $roleName, array $permissionNames = []): Role
{
    $role = Role::firstOrCreate([
        'name' => $roleName,
        'guard_name' => 'web',
    ]);

    $permissions = collect($permissionNames)
        ->map(fn (string $permissionName) => Permission::firstOrCreate([
            'name' => $permissionName,
            'guard_name' => 'web',
        ]));

    if ($permissions->isNotEmpty()) {
        $role->syncPermissions($permissions);
    }

    return $role;
}

test('a branch manager can manage descendants but not ancestors or users outside the branch', function () {
    $supplierRole = createRoleWithPermissions('supplier');
    $commercialRole = createRoleWithPermissions('commercial', branchManagerPermissions());
    $clientRole = createRoleWithPermissions('client');

    $supplier = User::factory()->withoutTwoFactor()->create();
    $commercial = User::factory()->withoutTwoFactor()->create();
    $client = User::factory()->withoutTwoFactor()->create();
    $outsider = User::factory()->withoutTwoFactor()->create();

    $supplier->assignRole($supplierRole);
    $commercial->assignRole($commercialRole);
    $client->assignRole($clientRole);

    $supplier->saveAsRoot();
    $commercial->appendToNode($supplier)->save();
    $client->appendToNode($commercial)->save();
    $outsider->saveAsRoot();

    expect($commercial->can('viewAny', User::class))->toBeTrue();
    expect($commercial->can('view', $client))->toBeTrue();
    expect($commercial->can('update', $client))->toBeTrue();
    expect($commercial->can('view', $supplier))->toBeFalse();
    expect($commercial->can('update', $supplier))->toBeFalse();
    expect($commercial->can('view', $outsider))->toBeFalse();
    expect($commercial->can('update', $outsider))->toBeFalse();
});

test('a branch manager can create allowed roles only inside its own branch', function () {
    $commercialRole = createRoleWithPermissions('commercial', branchManagerPermissions());
    createRoleWithPermissions('client');
    createRoleWithPermissions('admin');

    $commercial = User::factory()->withoutTwoFactor()->create();
    $descendantParent = User::factory()->withoutTwoFactor()->create();
    $outsideParent = User::factory()->withoutTwoFactor()->create();

    $commercial->assignRole($commercialRole);

    $commercial->saveAsRoot();
    $descendantParent->appendToNode($commercial)->save();
    $outsideParent->saveAsRoot();

    expect($commercial->can('create', [User::class, $commercial, ['client']]))->toBeTrue();
    expect($commercial->can('create', [User::class, $descendantParent, ['client']]))->toBeTrue();
    expect($commercial->can('create', [User::class, null, ['client']]))->toBeFalse();
    expect($commercial->can('create', [User::class, $outsideParent, ['client']]))->toBeFalse();
    expect($commercial->can('create', [User::class, $commercial, ['admin']]))->toBeFalse();
});

test('parent options return names and exclude the edited user and its descendants', function () {
    /** @var \Tests\TestCase $this */
    $commercialRole = createRoleWithPermissions('commercial', [
        ...branchManagerPermissions(),
        'users.move.branch',
    ]);
    $clientRole = createRoleWithPermissions('client');
    $supplierRole = createRoleWithPermissions('supplier');

    $commercial = User::factory()->withoutTwoFactor()->create(['name' => 'Responsable']);
    $candidate = User::factory()->withoutTwoFactor()->create(['name' => 'Parent possible']);
    $target = User::factory()->withoutTwoFactor()->create(['name' => 'Utilisateur édité']);
    $descendant = User::factory()->withoutTwoFactor()->create(['name' => 'Enfant interdit']);
    $client = User::factory()->withoutTwoFactor()->create(['name' => 'Client interdit']);

    $commercial->assignRole($commercialRole);
    $candidate->assignRole($supplierRole);
    $client->assignRole($clientRole);
    $commercial->saveAsRoot();
    $candidate->appendToNode($commercial)->save();
    $target->appendToNode($commercial)->save();
    $descendant->appendToNode($target)->save();
    $client->appendToNode($commercial)->save();

    $response = $this
        ->actingAs($commercial)
        ->getJson(route('users.parent-options', ['target_user_id' => $target->id], false))
        ->assertOk();

    $ids = collect($response->json('items'))->pluck('id');

    expect($ids)->toContain($candidate->id)
        ->not->toContain($target->id)
        ->not->toContain($descendant->id)
        ->not->toContain($client->id);
    expect($commercial->can('move', [$target, $client]))->toBeFalse();
    $response->assertJsonFragment(['id' => $candidate->id, 'name' => 'Parent possible']);
});

test('a dev cannot assign a protected role through the update endpoint', function () {
    /** @var \Tests\TestCase $this */
    $devRole = createRoleWithPermissions('dev');
    $commercialRole = createRoleWithPermissions('commercial');
    $adminRole = createRoleWithPermissions('admin');

    $dev = User::factory()->withoutTwoFactor()->create();
    $target = User::factory()->withoutTwoFactor()->create();

    $dev->assignRole($devRole);
    $target->assignRole($commercialRole);

    $dev->saveAsRoot();
    $target->appendToNode($dev)->save();

    $response = $this
        ->actingAs($dev)
        ->put(route('users.update', ['user' => $target->id], false), [
            'name' => $target->name,
            'alias' => $target->alias,
            'ref' => $target->ref,
            'phone' => $target->phone,
            'address_road' => $target->address_road,
            'address_zip' => $target->address_zip,
            'address_town' => $target->address_town,
            'email' => $target->email,
            'roles' => [$adminRole->id],
        ]);

    $response->assertForbidden();
});

test('an admin cannot remove its own admin role through the update endpoint', function () {
    /** @var \Tests\TestCase $this */
    $adminRole = createRoleWithPermissions('admin');
    $clientRole = createRoleWithPermissions('client');

    $admin = User::factory()->withoutTwoFactor()->create();

    $admin->assignRole($adminRole);
    $admin->saveAsRoot();

    $response = $this
        ->actingAs($admin)
        ->put(route('users.update', ['user' => $admin->id], false), [
            'name' => $admin->name,
            'alias' => $admin->alias,
            'ref' => $admin->ref,
            'phone' => $admin->phone,
            'address_road' => $admin->address_road,
            'address_zip' => $admin->address_zip,
            'address_town' => $admin->address_town,
            'email' => $admin->email,
            'roles' => [$clientRole->id],
        ]);

    $response->assertForbidden();
});

test('a user with commercial creation rights can access the users tree for its own branch', function () {
    createRoleWithPermissions('client');
    $commercialRole = createRoleWithPermissions('commercial-tree-only', clientCreatorPermissions());

    $commercial = User::factory()->withoutTwoFactor()->create();
    $client = User::factory()->withoutTwoFactor()->create();
    $outsider = User::factory()->withoutTwoFactor()->create();

    $commercial->assignRole($commercialRole);

    $commercial->saveAsRoot();
    $client->appendToNode($commercial)->save();
    $outsider->saveAsRoot();

    expect($commercial->can('viewAny', User::class))->toBeTrue();
    expect($commercial->can('view', $client))->toBeTrue();
    expect($commercial->can('view', $outsider))->toBeFalse();
});

test('a branch manager can manage database access for its own client descendants', function () {
    /** @var \Tests\TestCase $this */
    $commercialRole = createRoleWithPermissions('commercial-db', clientCreatorPermissions());
    $clientRole = createRoleWithPermissions('client');

    $commercial = User::factory()->withoutTwoFactor()->create();
    $client = User::factory()->withoutTwoFactor()->create();
    $outsider = User::factory()->withoutTwoFactor()->create();

    $commercial->assignRole($commercialRole);
    $client->assignRole($clientRole);
    $outsider->assignRole($clientRole);

    $commercial->saveAsRoot();
    $client->appendToNode($commercial)->save();
    $outsider->saveAsRoot();

    $dbProduct = DbProducts::query()->create([
        'name' => 'Test DB',
    ]);

    $this
        ->actingAs($commercial)
        ->get(route('users.db', ['user' => $client->id], false))
        ->assertOk();

    $this
        ->actingAs($commercial)
        ->post(route('users.editDb', ['user' => $client->id], false), [
            'db_ids' => [$dbProduct->id],
            'attributes' => [
                $dbProduct->id => ['m' => 12],
            ],
        ])
        ->assertSessionHasNoErrors()
        ->assertRedirect();

    expect($client->fresh()->dbProducts()->pluck('db_products.id')->all())
        ->toContain($dbProduct->id);

    $this
        ->actingAs($commercial)
        ->get(route('users.db', ['user' => $outsider->id], false))
        ->assertForbidden();
});

test('a manage-users branch manager can assign only roles that do not exceed its permissions', function () {
    $managerRole = createRoleWithPermissions('manager-branch', branchManagerPermissions());
    $clientRole = createRoleWithPermissions('client-limited', clientCreatorPermissions());
    $powerRole = createRoleWithPermissions('power-role', ['products.delete']);

    $manager = User::factory()->withoutTwoFactor()->create();
    $target = User::factory()->withoutTwoFactor()->create();

    $manager->assignRole($managerRole);
    $target->assignRole($clientRole);

    $manager->saveAsRoot();
    $target->appendToNode($manager)->save();

    expect($manager->can('assignRoles', [$target, ['client-limited']]))->toBeTrue();
    expect($manager->can('assignRoles', [$target, ['power-role']]))->toBeFalse();
});

test('a manage-users branch manager can update explicit permissions within its own rights only', function () {
    /** @var \Tests\TestCase $this */
    $managerRole = createRoleWithPermissions('manager-explicit', branchManagerPermissions());
    $clientRole = createRoleWithPermissions('client-explicit', clientCreatorPermissions());

    $manager = User::factory()->withoutTwoFactor()->create();
    $target = User::factory()->withoutTwoFactor()->create();

    $manager->assignRole($managerRole);
    $target->assignRole($clientRole);

    $manager->saveAsRoot();
    $target->appendToNode($manager)->save();

    $createClientsPermission = Permission::firstOrCreate([
        'name' => 'users.create.children',
        'guard_name' => 'web',
    ]);

    $deleteProductsPermission = Permission::firstOrCreate([
        'name' => 'products.delete',
        'guard_name' => 'web',
    ]);

    $this
        ->actingAs($manager)
        ->put(route('users.update', ['user' => $target->id], false), [
            'name' => $target->name,
            'alias' => $target->alias,
            'ref' => $target->ref,
            'phone' => $target->phone,
            'address_road' => $target->address_road,
            'address_zip' => $target->address_zip,
            'address_town' => $target->address_town,
            'email' => $target->email,
            'roles' => [$clientRole->id],
            'permissions' => [$createClientsPermission->id],
        ])
        ->assertRedirect();

    expect($target->fresh()->getDirectPermissions()->pluck('name')->all())
        ->toContain('users.create.children');

    $this
        ->actingAs($manager)
        ->put(route('users.update', ['user' => $target->id], false), [
            'name' => $target->name,
            'alias' => $target->alias,
            'ref' => $target->ref,
            'phone' => $target->phone,
            'address_road' => $target->address_road,
            'address_zip' => $target->address_zip,
            'address_town' => $target->address_town,
            'email' => $target->email,
            'roles' => [$clientRole->id],
            'permissions' => [$deleteProductsPermission->id],
        ])
        ->assertForbidden();
});

test('the permissions settings endpoint preserves roles and permissions the actor cannot delegate', function () {
    /** @var \Tests\TestCase $this */
    $managerRole = createRoleWithPermissions('manager-settings', branchManagerPermissions());
    $manageableRole = createRoleWithPermissions('manageable-existing', clientCreatorPermissions());
    $protectedExistingRole = createRoleWithPermissions('protected-existing', ['products.delete']);

    $manager = User::factory()->withoutTwoFactor()->create();
    $target = User::factory()->withoutTwoFactor()->create();

    $manager->assignRole($managerRole);
    $target->assignRole([$manageableRole, $protectedExistingRole]);

    $manager->saveAsRoot();
    $target->appendToNode($manager)->save();

    $target->givePermissionTo([
        Permission::firstOrCreate(['name' => 'users.create.children', 'guard_name' => 'web']),
        Permission::firstOrCreate(['name' => 'users.assign_roles.all', 'guard_name' => 'web']),
    ]);

    $this
        ->actingAs($manager)
        ->patch(route('permissions.update', ['user' => $target->id], false), [
            'roles' => [],
            'permissions' => [],
        ])
        ->assertSessionHasNoErrors()
        ->assertRedirect();

    expect($target->fresh()->roles()->pluck('name')->all())
        ->toContain('protected-existing')
        ->not->toContain('manageable-existing');

    expect($target->fresh()->getDirectPermissions()->pluck('name')->all())
        ->toContain('users.assign_roles.all')
        ->not->toContain('users.create.children');
});
