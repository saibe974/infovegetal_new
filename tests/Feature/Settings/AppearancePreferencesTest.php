<?php

use App\Models\User;
use App\Services\UserMetaSyncService;
use Inertia\Testing\AssertableInertia as Assert;

function appearancePreferencesPayload(array $overrides = []): array
{
    return array_replace_recursive([
        'version' => 1,
        'general' => [
            'theme' => 'dark',
            'template' => 'green',
            'density' => 'compact',
        ],
        'confirmations' => [
            'removeItem' => true,
            'clearCart' => false,
            'removeMissingImageLink' => true,
            'removeMissingImageLinks' => true,
        ],
        'pages' => [
            'dashboard' => [
                'enabled' => true,
                'view' => 'table',
                'rightSidebarOpen' => false,
            ],
            'products' => [
                'enabled' => true,
                'view' => 'grid',
                'rightSidebarOpen' => true,
                'autoOpenCartOnAdd' => false,
            ],
            'offers' => [
                'enabled' => true,
                'view' => 'table',
                'rightSidebarOpen' => false,
            ],
            'categories' => [
                'enabled' => true,
                'view' => 'table',
                'rightSidebarOpen' => false,
            ],
            'tags' => [
                'enabled' => true,
                'view' => 'table',
                'rightSidebarOpen' => false,
            ],
            'db-products' => [
                'enabled' => true,
                'view' => 'table',
                'rightSidebarOpen' => false,
            ],
            'missing-images' => [
                'enabled' => true,
                'view' => 'table',
                'rightSidebarOpen' => false,
            ],
            'users' => [
                'enabled' => false,
                'view' => 'accordion',
                'rightSidebarOpen' => false,
            ],
            'promotions' => [
                'enabled' => true,
                'view' => 'table',
                'rightSidebarOpen' => false,
            ],
            'carriers' => [
                'enabled' => true,
                'view' => 'table',
                'rightSidebarOpen' => false,
            ],
            'media' => [
                'enabled' => true,
                'view' => 'table',
                'rightSidebarOpen' => false,
            ],
        ],
    ], $overrides);
}

test('appearance preferences page is displayed', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->get(route('settings.appearance.edit'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('settings/appearance')
            ->where('editingUser.id', $user->id)
            ->where('appearancePreferences', null)
            ->where('userAbilities.can_manage_promotions', false));
});

test('appearance preferences can be stored on the user account', function () {
    $user = User::factory()->create();
    $preferences = appearancePreferencesPayload();

    $this->actingAs($user)
        ->putJson(route('settings.appearance.update'), $preferences)
        ->assertOk()
        ->assertJsonPath('preferences.general.theme', 'dark')
        ->assertJsonPath('preferences.confirmations.clearCart', false)
        ->assertJsonPath('preferences.pages.products.autoOpenCartOnAdd', false);

    $meta = $user->usersMeta()->where('key', 'appearance_preferences')->firstOrFail();

    expect($meta->type)->toBe('json')
        ->and(json_decode($meta->value, true))->toBe($preferences);
});

test('appearance preferences reject unsupported display values', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->putJson(route('settings.appearance.update'), appearancePreferencesPayload([
            'general' => ['template' => 'rainbow'],
            'pages' => ['products' => ['view' => 'carousel']],
        ]))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['general.template', 'pages.products.view']);
});

function customAppearanceTemplate(array $overrides = []): array
{
    return array_replace([
        'id' => 'custom-ab12cd',
        'name' => 'Mon modèle',
        'accent' => '#c2410c',
        'accentDark' => '#fb923c',
        'buttons' => 'accent',
        'surface' => 'tinted',
        'radius' => 0.75,
        'font' => 'instrument',
    ], $overrides);
}

test('custom appearance templates are stored and can be selected', function () {
    $user = User::factory()->create();
    $preferences = appearancePreferencesPayload([
        'general' => ['template' => 'custom-ab12cd'],
        'confirmations' => ['deleteUser' => false],
    ]);
    $preferences['templates'] = [customAppearanceTemplate()];

    $this->actingAs($user)
        ->putJson(route('settings.appearance.update'), $preferences)
        ->assertOk()
        ->assertJsonPath('preferences.general.template', 'custom-ab12cd')
        ->assertJsonPath('preferences.templates.0.accent', '#c2410c')
        ->assertJsonPath('preferences.confirmations.deleteUser', false);
});

test('appearance template must be a preset or one of the custom templates', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->putJson(route('settings.appearance.update'), appearancePreferencesPayload([
            'general' => ['template' => 'custom-zz99zz'],
        ]))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['general.template']);
});

test('custom appearance templates only accept safe style values', function () {
    $user = User::factory()->create();
    $preferences = appearancePreferencesPayload();
    $preferences['templates'] = [customAppearanceTemplate([
        'accent' => 'red;}body{display:none',
        'radius' => 4,
        'font' => 'Comic Sans',
    ])];

    $this->actingAs($user)
        ->putJson(route('settings.appearance.update'), $preferences)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['templates.0.accent', 'templates.0.radius', 'templates.0.font']);
});

test('account appearance preferences are shared with inertia pages', function () {
    $user = User::factory()->create();
    $preferences = appearancePreferencesPayload();
    $user->usersMeta()->create([
        'key' => 'appearance_preferences',
        'title' => 'Préférences d’affichage',
        'value' => json_encode($preferences),
        'type' => 'json',
    ]);

    $this->actingAs($user)
        ->get(route('settings.appearance.edit'))
        ->assertInertia(fn (Assert $page) => $page
            ->where('appearancePreferences', $preferences));
});

test('profile metadata synchronization preserves appearance preferences', function () {
    $user = User::factory()->create();
    $user->usersMeta()->create([
        'key' => 'appearance_preferences',
        'title' => 'Préférences d’affichage',
        'value' => json_encode(appearancePreferencesPayload()),
        'type' => 'json',
    ]);

    app(UserMetaSyncService::class)->sync($user, []);

    expect($user->usersMeta()->where('key', 'appearance_preferences')->exists())->toBeTrue();
});
