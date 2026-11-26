<?php

use App\Models\Cart;
use App\Models\File;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Spatie\Permission\Models\Permission;

function uninvoicedDeleter(): User
{
    $permission = Permission::firstOrCreate(['name' => 'orders.delete.uninvoiced', 'guard_name' => 'web']);
    $user = User::factory()->withoutTwoFactor()->create();
    $user->givePermissionTo($permission);

    return $user;
}

it('lets a user with the permission delete a submitted order that has no invoice', function () {
    Storage::fake('local');
    $client = User::factory()->withoutTwoFactor()->create();
    $cart = Cart::create(['user_id' => $client->id, 'status' => 'processing']);
    Storage::disk('local')->put('user-meta/'.$client->id.'/commandes/order.pdf', 'pdf');
    File::create([
        'user_id' => $client->id, 'cart_id' => $cart->id, 'document_key' => 'order-pdf', 'disk' => 'local',
        'file_name' => 'order.pdf', 'file_path' => 'user-meta/'.$client->id.'/commandes/order.pdf', 'file_size' => 3,
    ]);

    $this->actingAs(uninvoicedDeleter())->deleteJson('/cart/'.$cart->id)->assertOk();

    expect(Cart::find($cart->id))->toBeNull()
        ->and(File::where('cart_id', $cart->id)->exists())->toBeFalse();
    Storage::disk('local')->assertMissing('user-meta/'.$client->id.'/commandes/order.pdf');
});

it('refuses to delete an invoiced order even with the permission', function () {
    $client = User::factory()->withoutTwoFactor()->create();
    $cart = Cart::create(['user_id' => $client->id, 'status' => 'delivered']);
    DB::table('order_documents')->insert([
        'cart_id' => $cart->id, 'issuer_id' => $client->id, 'kind' => 'invoice', 'number' => 'F-1',
        'snapshot' => json_encode(['lines' => []]), 'issued_at' => now(),
    ]);

    $this->actingAs(uninvoicedDeleter())->deleteJson('/cart/'.$cart->id)->assertForbidden();

    expect(Cart::find($cart->id))->not->toBeNull();
});

it('refuses to delete a submitted order without the permission', function () {
    $client = User::factory()->withoutTwoFactor()->create();
    $cart = Cart::create(['user_id' => $client->id, 'status' => 'processing']);

    $this->actingAs($client)->deleteJson('/cart/'.$cart->id)->assertForbidden();

    expect(Cart::find($cart->id))->not->toBeNull();
});
