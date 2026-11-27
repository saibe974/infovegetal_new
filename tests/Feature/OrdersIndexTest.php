<?php

use App\Models\Cart;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

test('guests are redirected from the orders page', function () {
    $this->get('/orders')->assertRedirect(route('login'));
});

test('a client only sees their own orders, with counts per status', function () {
    $client = User::factory()->withoutTwoFactor()->create();
    $other = User::factory()->withoutTwoFactor()->create();
    Cart::create(['user_id' => $client->id, 'status' => 'processing', 'items_total' => 10, 'shipping_total' => 5]);
    Cart::create(['user_id' => $client->id, 'status' => 'delivered', 'items_total' => 20]);
    Cart::create(['user_id' => $other->id, 'status' => 'processing', 'items_total' => 99]);

    $this->actingAs($client)->get('/orders')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('orders/index')
            ->has('collection.data', 2)
            ->where('summary.count', 2)
            ->where('summary.total', 35)
            ->where('statusCounts.processing', 1)
            ->where('statusCounts.delivered', 1));
});

test('orders can be filtered by status and searched by number', function () {
    $client = User::factory()->withoutTwoFactor()->create();
    $processing = Cart::create(['user_id' => $client->id, 'status' => 'processing']);
    $delivered = Cart::create(['user_id' => $client->id, 'status' => 'delivered']);

    $this->actingAs($client)->get('/orders?status[]=delivered')
        ->assertInertia(fn (Assert $page) => $page
            ->has('collection.data', 1)
            ->where('collection.data.0.id', $delivered->id)
            // Les décomptes ignorent le filtre de statut pour garder les autres onglets utiles.
            ->where('statusCounts.processing', 1));

    $this->actingAs($client)->get('/orders?q=%23'.$processing->id)
        ->assertInertia(fn (Assert $page) => $page
            ->has('collection.data', 1)
            ->where('collection.data.0.id', $processing->id));
});

test('orders can be sorted by total', function () {
    $client = User::factory()->withoutTwoFactor()->create();
    $small = Cart::create(['user_id' => $client->id, 'status' => 'processing', 'items_total' => 5]);
    $big = Cart::create(['user_id' => $client->id, 'status' => 'processing', 'items_total' => 50]);

    $this->actingAs($client)->get('/orders?sort=total&dir=asc')
        ->assertInertia(fn (Assert $page) => $page
            ->where('collection.data.0.id', $small->id)
            ->where('collection.data.1.id', $big->id));
});

test('invalid filters are rejected', function () {
    $client = User::factory()->withoutTwoFactor()->create();

    $this->actingAs($client)->get('/orders?sort=password')->assertSessionHasErrors('sort');
});

test('orders can be exported as CSV with the current filters', function () {
    $client = User::factory()->withoutTwoFactor()->create();
    $cart = Cart::create(['user_id' => $client->id, 'status' => 'delivered', 'items_total' => 12.5]);
    Cart::create(['user_id' => $client->id, 'status' => 'processing']);

    $response = $this->actingAs($client)->get('/orders/export?status[]=delivered');

    $response->assertOk();
    $csv = $response->streamedContent();
    $lines = array_values(array_filter(explode("\n", trim($csv))));

    expect($lines)->toHaveCount(2)
        ->and($lines[1])->toStartWith($cart->id.';')
        ->and($lines[1])->toContain('12,50');
});
