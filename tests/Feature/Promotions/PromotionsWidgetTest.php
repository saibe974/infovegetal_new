<?php

use App\Domain\Promotions\Enums\PromotionStatus;
use App\Models\Promotion;
use App\Models\User;
use Spatie\Permission\Models\Role;

function widgetPromotion(User $owner, array $attributes = []): Promotion
{
    return Promotion::create(array_merge([
        'title' => 'Promotion widget',
        'slug' => 'promotion-widget-'.fake()->unique()->numberBetween(1, 999999),
        'status' => PromotionStatus::Active,
        'visibility' => 'public',
        'created_by_id' => $owner->id,
        'responsible_user_id' => $owner->id,
        'published_at' => now(),
    ], $attributes));
}

test('guests cannot access the promotions widget', function () {
    $this->getJson(route('api.promotions-widget.index'))->assertUnauthorized();
});

test('managers see their ongoing promotions first, then the scheduled ones', function () {
    $commercial = User::factory()->withoutTwoFactor()->create();
    $commercial->assignRole(Role::firstOrCreate(['name' => 'commercial', 'guard_name' => 'web']));
    $otherOwner = User::factory()->withoutTwoFactor()->create();

    $scheduled = widgetPromotion($commercial, ['title' => 'Bientôt', 'starts_at' => now()->addDays(3)]);
    $active = widgetPromotion($commercial, ['title' => 'En cours', 'ends_at' => now()->addDays(5)]);
    widgetPromotion($commercial, ['title' => 'Brouillon', 'status' => PromotionStatus::Draft]);
    widgetPromotion($commercial, ['title' => 'Finie', 'ends_at' => now()->subDay()]);
    widgetPromotion($otherOwner, ['title' => 'Pas à moi']);

    $response = $this->actingAs($commercial)
        ->getJson(route('api.promotions-widget.index'))
        ->assertOk();

    expect($response->json('mode'))->toBe('manage');
    expect($response->json('total'))->toBe(2);
    expect($response->json('items.*.id'))->toBe([$active->id, $scheduled->id]);
    expect($response->json('items.0.status'))->toBe('active');
    expect($response->json('items.1.status'))->toBe('scheduled');
    expect($response->json('items.0.url'))->toBe(route('promotions.edit.general', $active, false));
});

test('the widget can be limited to ongoing or upcoming promotions', function () {
    $commercial = User::factory()->withoutTwoFactor()->create();
    $commercial->assignRole(Role::firstOrCreate(['name' => 'commercial', 'guard_name' => 'web']));

    $scheduled = widgetPromotion($commercial, ['starts_at' => now()->addDays(3)]);
    $active = widgetPromotion($commercial);

    $this->actingAs($commercial)
        ->getJson(route('api.promotions-widget.index', ['status' => 'active']))
        ->assertOk()
        ->assertJsonPath('total', 1)
        ->assertJsonPath('items.0.id', $active->id)
        ->assertJsonCount(1, 'items');

    $this->actingAs($commercial)
        ->getJson(route('api.promotions-widget.index', ['status' => 'scheduled', 'limit' => 1]))
        ->assertOk()
        ->assertJsonPath('total', 1)
        ->assertJsonPath('items.0.id', $scheduled->id)
        ->assertJsonCount(1, 'items');
});

test('customers see the offers open to them, scheduled ones linking to their countdown preview', function () {
    $owner = User::factory()->withoutTwoFactor()->create();
    $customer = User::factory()->withoutTwoFactor()->create(['active' => true]);

    $public = widgetPromotion($owner, ['title' => 'Publique', 'presentation_title' => 'Offre publique']);
    $upcoming = widgetPromotion($owner, ['title' => 'Bientôt', 'starts_at' => now()->addDay()]);
    widgetPromotion($owner, ['title' => 'Ciblée', 'visibility' => 'targeted']);
    widgetPromotion($owner, ['title' => 'Brouillon', 'status' => PromotionStatus::Draft]);

    $response = $this->actingAs($customer)
        ->getJson(route('api.promotions-widget.index'))
        ->assertOk();

    expect($response->json('mode'))->toBe('offers');
    expect($response->json('items.*.id'))->toBe([$public->id, $upcoming->id]);
    expect($response->json('items.0.title'))->toBe('Offre publique');
    expect($response->json('items.0.url'))->toBe(route('offers.show', $public->slug, false));
    expect($response->json('items.1.url'))->toBe(route('offers.show', $upcoming->slug, false));
    expect($response->json('items.0.responsible'))->toBeNull();
});
