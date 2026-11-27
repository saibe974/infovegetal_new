<?php

use App\Http\Controllers\Settings\DashboardLayoutController;
use App\Models\User;

function dashboardWidget(array $attributes = []): array
{
    return array_merge([
        'id' => 'widget-1',
        'type' => 'promotions',
        'title' => 'Promotions',
        'x' => 0,
        'y' => 0,
        'w' => 4,
        'h' => 5,
    ], $attributes);
}

test('widget settings are saved with the layout', function () {
    $user = User::factory()->withoutTwoFactor()->create();
    $settings = ['view' => 'cards', 'limit' => 12, 'showBanner' => false];

    $this->actingAs($user)
        ->putJson(route('settings.dashboard-layout.update'), [
            'widgets' => [dashboardWidget(['settings' => $settings]), dashboardWidget(['id' => 'widget-2'])],
        ])
        ->assertOk();

    $layout = DashboardLayoutController::layoutFor($user->fresh());
    expect($layout[0]['settings'])->toBe($settings);
    expect($layout[1])->not->toHaveKey('settings');
});

test('empty widget settings are not stored', function () {
    $user = User::factory()->withoutTwoFactor()->create();

    $this->actingAs($user)
        ->putJson(route('settings.dashboard-layout.update'), [
            'widgets' => [dashboardWidget(['settings' => []])],
        ])
        ->assertOk();

    expect(DashboardLayoutController::layoutFor($user->fresh())[0])->not->toHaveKey('settings');
});

test('widget settings only accept scalar values and simple keys', function (array $settings) {
    $user = User::factory()->withoutTwoFactor()->create();

    $this->actingAs($user)
        ->putJson(route('settings.dashboard-layout.update'), [
            'widgets' => [dashboardWidget(['settings' => $settings])],
        ])
        ->assertUnprocessable();

    expect(DashboardLayoutController::layoutFor($user->fresh()))->toBeNull();
})->with([
    'nested value' => [['view' => ['list']]],
    'list instead of object' => [['list', 'cards']],
    'invalid key' => [['bad key!' => true]],
    'too long string' => [['view' => str_repeat('a', 256)]],
]);
