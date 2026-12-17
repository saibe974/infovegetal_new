<?php

use App\Http\Controllers\Settings\DashboardLayoutController;
use App\Models\User;
use App\Services\DashboardAccessService;
use Spatie\Permission\Models\Role;

function presetUser(?string $role = null): User
{
    $user = User::factory()->withoutTwoFactor()->create();
    if ($role) {
        $user->assignRole(Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']));
    }

    return $user;
}

function presetWidget(string $type, string $id): array
{
    return ['id' => $id, 'type' => $type, 'title' => $type, 'x' => 0, 'y' => 0, 'w' => 4, 'h' => 5];
}

test('the highest own role is used', function () {
    $user = presetUser('client');
    $user->assignRole(Role::firstOrCreate(['name' => 'commercial', 'guard_name' => 'web']));

    expect(app(DashboardAccessService::class)->roleOf($user->fresh()))->toBe('commercial');
});

test('only dev can manage presets and widget roles', function (string $role) {
    $preset = app(DashboardAccessService::class)->savePreset(null, 'client', 'Client', [presetWidget('carts', 'w1')]);

    $this->actingAs(presetUser($role))
        ->postJson(route('settings.dashboard-presets.store'), ['role' => 'client', 'name' => 'X', 'widgets' => [presetWidget('carts', 'w1')]])
        ->assertForbidden();
    $this->putJson(route('settings.dashboard-presets.update', $preset['id']), ['role' => 'client', 'name' => 'Y'])
        ->assertForbidden();
    $this->deleteJson(route('settings.dashboard-presets.destroy', $preset['id']))
        ->assertForbidden();
    $this->putJson(route('settings.dashboard-widget-roles.update', 'promotions'), ['min_role' => 'admin'])
        ->assertForbidden();
})->with(['admin', 'commercial', 'client']);

test('a dev creates named presets without the widgets above their role', function () {
    $this->actingAs(presetUser('dev'))
        ->postJson(route('settings.dashboard-presets.store'), [
            'role' => 'client',
            'name' => 'Compact',
            'widgets' => [presetWidget('carts', 'w1'), presetWidget('recent-logins', 'w2')],
        ])
        ->assertCreated()
        ->assertJsonPath('preset.name', 'Compact')
        ->assertJsonCount(1, 'preset.widgets');

    $this->postJson(route('settings.dashboard-presets.store'), [
        'role' => 'client', 'name' => 'Large', 'widgets' => [presetWidget('carts', 'w1')],
    ])->assertCreated();

    // Même nom pour le même rôle : refusé ; pour un autre rôle : accepté.
    $this->postJson(route('settings.dashboard-presets.store'), [
        'role' => 'client', 'name' => 'Compact', 'widgets' => [presetWidget('carts', 'w1')],
    ])->assertUnprocessable();
    $this->postJson(route('settings.dashboard-presets.store'), [
        'role' => 'commercial', 'name' => 'Compact', 'widgets' => [presetWidget('carts', 'w1')],
    ])->assertCreated();

    expect(app(DashboardAccessService::class)->presets())->toHaveCount(3);
});

test('renaming keeps the widgets, lowering the role drops those above it', function () {
    $access = app(DashboardAccessService::class);
    $preset = $access->savePreset(null, 'admin', 'Admin', [presetWidget('carts', 'w1'), presetWidget('recent-logins', 'w2')]);

    $this->actingAs(presetUser('dev'))
        ->putJson(route('settings.dashboard-presets.update', $preset['id']), ['role' => 'admin', 'name' => 'Pilotage'])
        ->assertOk()
        ->assertJsonPath('preset.name', 'Pilotage')
        ->assertJsonCount(2, 'preset.widgets');

    $this->putJson(route('settings.dashboard-presets.update', $preset['id']), ['role' => 'client', 'name' => 'Pilotage'])
        ->assertOk()
        ->assertJsonCount(1, 'preset.widgets');

    $this->deleteJson(route('settings.dashboard-presets.destroy', $preset['id']))->assertOk();
    expect($access->presets())->toBe([]);
});

test('an unknown role is refused', function () {
    $this->actingAs(presetUser('dev'))
        ->postJson(route('settings.dashboard-presets.store'), ['role' => 'boss', 'name' => 'X', 'widgets' => [presetWidget('carts', 'w1')]])
        ->assertUnprocessable();
});

test('users see the presets of their role and lower ones; the first of their role is the default', function () {
    $access = app(DashboardAccessService::class);
    $access->savePreset(null, 'client', 'Client', [presetWidget('carts', 'client-carts')]);
    $access->savePreset(null, 'commercial', 'Sales', [presetWidget('promotions', 'com-promos')]);
    $access->savePreset(null, 'commercial', 'Sales 2', [presetWidget('carts', 'com-carts')]);
    $access->savePreset(null, 'admin', 'Admin', [presetWidget('carts', 'admin-carts')]);

    expect(array_column($access->presetsFor('commercial'), 'name'))->toBe(['Sales', 'Sales 2', 'Client']);
    expect($access->layoutFor(presetUser('supplier'))[0]['id'])->toBe('client-carts');
    expect($access->layoutFor(presetUser('commercial'))[0]['id'])->toBe('com-promos');
    expect($access->layoutFor(presetUser('guest')))->toBeNull();
});

test('raising the minimum role removes the widget from lower layouts', function () {
    $client = presetUser('client');
    $this->actingAs($client)
        ->putJson(route('settings.dashboard-layout.update'), [
            'widgets' => [presetWidget('carts', 'w1'), presetWidget('promotions', 'w2')],
        ])
        ->assertOk();

    $this->actingAs(presetUser('dev'))
        ->putJson(route('settings.dashboard-widget-roles.update', 'promotions'), ['min_role' => 'commercial'])
        ->assertOk();

    $access = app(DashboardAccessService::class);
    expect(array_column($access->layoutFor($client->fresh()), 'type'))->toBe(['carts']);

    // Le widget est retiré du layout enregistré dès la sauvegarde suivante.
    $this->actingAs($client)
        ->putJson(route('settings.dashboard-layout.update'), [
            'widgets' => [presetWidget('carts', 'w1'), presetWidget('promotions', 'w2')],
        ])
        ->assertOk()
        ->assertJsonCount(1, 'layout');
    expect(DashboardLayoutController::layoutFor($client->fresh()))->toHaveCount(1);

    // Et son endpoint lui est refusé.
    $this->actingAs($client)->getJson(route('api.promotions-widget.index'))->assertForbidden();
});

test('a dev may open a widget to everyone, overriding the code default', function () {
    $this->actingAs(presetUser('dev'))
        ->putJson(route('settings.dashboard-widget-roles.update', 'recent-logins'), ['min_role' => null])
        ->assertOk();

    expect(app(DashboardAccessService::class)->allows('client', 'recent-logins'))->toBeTrue();
});
