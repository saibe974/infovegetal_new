<?php

use App\Models\Carrier;
use App\Models\DbProducts;
use App\Models\User;
use Spatie\Permission\Models\Role;

function carriersWidgetUser(string $role): User
{
    $user = User::factory()->withoutTwoFactor()->create();
    $user->assignRole(Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']));

    return $user;
}

function carriersWidgetCarrier(string $name, array $bases = []): Carrier
{
    $carrier = Carrier::create(['name' => $name, 'minimum_delay_hours' => 24, 'order_cutoff_time' => '12:00']);
    foreach ($bases as $base) {
        $carrier->dbProducts()->attach($base->id, ['supplement_per_roll' => 0]);
    }

    return $carrier;
}

test('guests cannot access the carriers widget', function () {
    $this->getJson(route('api.carriers-widget.index'))->assertUnauthorized();
});

test('non admin users are forbidden', function () {
    $this->actingAs(carriersWidgetUser('commercial'))
        ->getJson(route('api.carriers-widget.index'))
        ->assertForbidden();
});

test('admins get carriers sorted by name with their bases and zone count', function () {
    $base = DbProducts::create(['name' => 'DDK']);
    carriersWidgetCarrier('Zeta transports');
    carriersWidgetCarrier('Alpha transports', [$base]);

    $response = $this->actingAs(carriersWidgetUser('admin'))
        ->getJson(route('api.carriers-widget.index'))
        ->assertOk();

    expect($response->json('items.*.name'))->toBe(['Alpha transports', 'Zeta transports']);
    expect($response->json('items.0.db_products.0.name'))->toBe('DDK');
    expect($response->json('items.0.zones_count'))->toBe(0);
    expect($response->json('total'))->toBe(2);
});

test('the widget searches by carrier or base name and honours the limit', function () {
    $base = DbProducts::create(['name' => 'Peplant']);
    carriersWidgetCarrier('Express nord');
    carriersWidgetCarrier('Express sud');
    carriersWidgetCarrier('Rapide', [$base]);

    $admin = carriersWidgetUser('admin');

    $byName = $this->actingAs($admin)
        ->getJson(route('api.carriers-widget.index', ['q' => 'express', 'limit' => 1]))
        ->assertOk();
    expect($byName->json('items'))->toHaveCount(1);
    expect($byName->json('total'))->toBe(2);

    $byBase = $this->actingAs($admin)
        ->getJson(route('api.carriers-widget.index', ['q' => 'peplant']))
        ->assertOk();
    expect($byBase->json('items.*.name'))->toBe(['Rapide']);
});
