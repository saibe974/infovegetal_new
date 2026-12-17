<?php

use App\Models\Cart;
use App\Models\User;

test('guests cannot access the orders widget', function () {
    $this->getJson(route('api.carts-widget.index'))->assertUnauthorized();
});

test('a client only gets their own orders', function () {
    $client = User::factory()->withoutTwoFactor()->create();
    $other = User::factory()->withoutTwoFactor()->create();
    $mine = Cart::create(['user_id' => $client->id, 'status' => 'processing']);
    Cart::create(['user_id' => $other->id, 'status' => 'processing']);

    $response = $this->actingAs($client)->getJson(route('api.carts-widget.index'))->assertOk();

    expect($response->json('items.*.id'))->toBe([$mine->id]);
    expect($response->json('total'))->toBe(1);
});

test('the widget filters by status, searches and honours the limit, 0 meaning all', function () {
    $client = User::factory()->withoutTwoFactor()->create();
    $processing = Cart::create(['user_id' => $client->id, 'status' => 'processing']);
    foreach (range(1, 12) as $i) {
        Cart::create(['user_id' => $client->id, 'status' => 'delivered']);
    }

    $byStatus = $this->actingAs($client)
        ->getJson(route('api.carts-widget.index', ['status' => 'delivered', 'limit' => 5]))
        ->assertOk();
    expect($byStatus->json('items'))->toHaveCount(5);
    expect($byStatus->json('total'))->toBe(12);

    $all = $this->actingAs($client)->getJson(route('api.carts-widget.index', ['limit' => 0]))->assertOk();
    expect($all->json('items'))->toHaveCount(13);

    $search = $this->actingAs($client)
        ->getJson(route('api.carts-widget.index', ['q' => '#'.$processing->id]))
        ->assertOk();
    expect($search->json('items.*.id'))->toBe([$processing->id]);
});
