<?php

use App\Models\LoginLog;
use App\Models\User;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

function usersWidgetRole(string $name, array $permissions = []): Role
{
    $role = Role::firstOrCreate(['name' => $name, 'guard_name' => 'web']);
    $role->syncPermissions(collect($permissions)->map(
        fn (string $permission) => Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web'])
    ));

    return $role;
}

test('guests cannot access the users widget', function () {
    $this->getJson(route('api.users-widget.index'))->assertUnauthorized();
});

test('commercials without the users.view permission are forbidden', function () {
    $commercial = User::factory()->withoutTwoFactor()->create();
    $commercial->assignRole(usersWidgetRole('commercial'));

    $this->actingAs($commercial)
        ->getJson(route('api.users-widget.index'))
        ->assertForbidden();
});

test('users under the minimum role are forbidden', function () {
    $client = User::factory()->withoutTwoFactor()->create();
    $client->assignRole(usersWidgetRole('client', ['users.view.branch']));

    $this->actingAs($client)
        ->getJson(route('api.users-widget.index'))
        ->assertForbidden();
});

test('a branch manager only sees its branch', function () {
    $commercial = User::factory()->withoutTwoFactor()->create(['name' => 'Commercial']);
    $commercial->assignRole(usersWidgetRole('commercial', ['users.view.branch']));
    $client = User::factory()->withoutTwoFactor()->create(['name' => 'Client inside']);
    $outsider = User::factory()->withoutTwoFactor()->create(['name' => 'Outsider']);

    $commercial->saveAsRoot();
    $client->appendToNode($commercial)->save();
    $outsider->saveAsRoot();

    $response = $this->actingAs($commercial)
        ->getJson(route('api.users-widget.index', ['sort' => 'name']))
        ->assertOk();

    $ids = collect($response->json('items'))->pluck('id');
    expect($ids)->toContain($client->id)->not->toContain($outsider->id);
    expect($response->json('total'))->toBe($ids->count());
    expect($response->json('can_impersonate'))->toBeTrue();
});

test('users are sorted by last login by default, never logged in last', function () {
    $admin = User::factory()->withoutTwoFactor()->create(['name' => 'Admin']);
    $admin->assignRole(usersWidgetRole('admin'));
    $old = User::factory()->withoutTwoFactor()->create(['name' => 'Old login']);
    $recent = User::factory()->withoutTwoFactor()->create(['name' => 'Recent login']);
    $never = User::factory()->withoutTwoFactor()->create(['name' => 'Never logged']);
    LoginLog::create(['user_id' => $old->id, 'login_at' => now()->subDays(3)]);
    LoginLog::create(['user_id' => $old->id, 'login_at' => now()->subDays(10)]);
    LoginLog::create(['user_id' => $recent->id, 'login_at' => now()->subHour()]);

    $response = $this->actingAs($admin)
        ->getJson(route('api.users-widget.index', ['q' => 'log']))
        ->assertOk();

    expect($response->json('items.*.id'))->toBe([$recent->id, $old->id, $never->id]);
    expect($response->json('items.0.last_login_at'))->not->toBeNull();
    expect($response->json('items.2.last_login_at'))->toBeNull();
});

test('the widget searches by name and honours the limit', function () {
    $admin = User::factory()->withoutTwoFactor()->create(['name' => 'Admin']);
    $admin->assignRole(usersWidgetRole('admin'));
    User::factory()->withoutTwoFactor()->count(3)->sequence(
        ['name' => 'Jardin Dupont'],
        ['name' => 'Jardin Martin'],
        ['name' => 'Pépinière Durand'],
    )->create();

    $response = $this->actingAs($admin)
        ->getJson(route('api.users-widget.index', ['q' => 'jardin', 'limit' => 1]))
        ->assertOk();

    expect($response->json('items'))->toHaveCount(1);
    expect($response->json('items.0.name'))->toStartWith('Jardin');
    expect($response->json('total'))->toBe(2);
});
