<?php

use App\Models\DbProductBillingUser;
use App\Models\DbProducts;
use App\Models\DbProductSellerUser;
use App\Models\User;
use App\Support\PermissionCatalog;
use Database\Seeders\RoleSeeder;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;

beforeEach(function () {
    $this->seed(RoleSeeder::class);
    $this->database = DbProducts::create(['name' => 'DDK', 'country' => 'DK']);
});

function dbAccessUser(string $role): User
{
    $user = User::factory()->withoutTwoFactor()->create();
    $user->assignRole($role);

    return $user;
}

function dbAccessBillingUser(DbProducts $database, User $user): void
{
    DbProductBillingUser::create(['db_product_id' => $database->id, 'billing_user_id' => $user->id, 'active' => true]);
}

test('a commercial who invoices a database manages it but cannot delete it', function () {
    $commercial = dbAccessUser('commercial');
    dbAccessBillingUser($this->database, $commercial);

    $this->actingAs($commercial)->get(route('db-products.edit', $this->database, false))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('products/db-edit')
            ->where('dbProduct.abilities.update', true)
            ->where('dbProduct.abilities.delete', false)
            ->where('canManageOwners', false));
    $this->actingAs($commercial)->get(route('db-products.mapping', $this->database, false))->assertOk();
    $this->actingAs($commercial)->get(route('db-products.billing', $this->database, false))->assertOk();
    $this->actingAs($commercial)
        ->put(route('db-products.update', $this->database, false), ['name' => 'DDK Danemark'])
        ->assertRedirect();

    expect($this->database->fresh()->name)->toBe('DDK Danemark');

    $this->actingAs($commercial)
        ->put(route('db-products.update', $this->database, false), ['name' => 'DDK', 'owner_ids' => [$commercial->id]])
        ->assertForbidden();
    $this->actingAs($commercial)->delete(route('db-products.destroy', $this->database, false))->assertForbidden();

    expect(DbProducts::find($this->database->id))->not->toBeNull();
});

test('a commercial without any link to a database cannot open or change it', function () {
    $outsider = dbAccessUser('commercial');

    $this->actingAs($outsider)->get(route('db-products.edit', $this->database, false))->assertForbidden();
    $this->actingAs($outsider)->get(route('db-products.billing', $this->database, false))->assertForbidden();
    $this->actingAs($outsider)
        ->put(route('db-products.update', $this->database, false), ['name' => 'Piratée'])
        ->assertForbidden();
    $this->actingAs($outsider)->get(route('db-products.index', [], false))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('products/db-index')
            ->where('canCreate', true));
});

test('the database list shows a commercial only the databases he works on', function () {
    $commercial = dbAccessUser('commercial');
    dbAccessBillingUser($this->database, $commercial);
    $other = DbProducts::create(['name' => 'Autre']);
    // A link as a buyer does not make a database his to manage.
    $commercial->dbProducts()->attach($other->id);

    $ids = DbProducts::query()->workedOnBy($commercial)->pluck('id')->all();

    expect($ids)->toBe([$this->database->id]);
    $this->actingAs($commercial)->getJson(route('api.db-products.index', [], false))
        ->assertOk()
        ->assertJsonCount(1)
        ->assertJsonPath('0.id', $this->database->id);
});

test('a seller opens the billing screen but does not manage the database unless delegated', function () {
    $billing = dbAccessUser('commercial');
    $seller = dbAccessUser('commercial');
    dbAccessBillingUser($this->database, $billing);
    $rule = DbProductSellerUser::create([
        'db_product_id' => $this->database->id,
        'seller_user_id' => $seller->id,
        'billing_user_id' => $billing->id,
        'active' => true,
        'can_manage' => false,
    ]);

    $this->actingAs($seller)->get(route('db-products.billing', $this->database, false))->assertOk();
    $this->actingAs($seller)->get(route('db-products.edit', $this->database, false))->assertForbidden();

    $rule->update(['can_manage' => true]);

    $this->actingAs($seller)->get(route('db-products.edit', $this->database, false))->assertOk();
});

test('a commercial creates his own database, owns it, shares it and may delete it', function () {
    $commercial = dbAccessUser('commercial');
    $colleague = dbAccessUser('commercial');

    $this->actingAs($commercial)->get(route('db-products.create', [], false))->assertOk();
    $this->actingAs($commercial)
        ->post(route('db-products.store', [], false), ['name' => 'Ma base', 'category_mode' => 'column'])
        ->assertRedirect(route('db-products.index', [], false));

    $created = DbProducts::where('name', 'Ma base')->firstOrFail();
    expect($created->isOwnedBy($commercial))->toBeTrue()
        ->and($created->isManagedBy($commercial))->toBeTrue()
        ->and(DbProductBillingUser::query()
            ->where('db_product_id', $created->id)
            ->where('billing_user_id', $commercial->id)
            ->where('active', true)
            ->exists())->toBeTrue()
        ->and($commercial->dbProducts()->whereKey($created->id)->exists())->toBeTrue();

    $this->actingAs($commercial)->get(route('db-products.edit', $created, false))
        ->assertInertia(fn (Assert $page) => $page
            ->where('canManageOwners', true)
            ->where('ownerIds', [$commercial->id])
            ->where('dbProduct.abilities.delete', true));

    $this->actingAs($commercial)
        ->put(route('db-products.update', $created, false), [
            'name' => 'Ma base',
            'owner_ids' => [$commercial->id, $colleague->id],
        ])
        ->assertRedirect();

    expect($created->isOwnedBy($colleague))->toBeTrue();

    $this->actingAs($colleague)->delete(route('db-products.destroy', $created, false))->assertRedirect();

    expect(DbProducts::find($created->id))->toBeNull();
});

test('a supplier who creates a database owns it without invoicing it', function () {
    $supplier = dbAccessUser('supplier');

    $this->actingAs($supplier)
        ->post(route('db-products.store', [], false), ['name' => 'Base fournisseur', 'category_mode' => 'column'])
        ->assertRedirect(route('db-products.index', [], false));

    $created = DbProducts::where('name', 'Base fournisseur')->firstOrFail();
    expect($created->isOwnedBy($supplier))->toBeTrue()
        ->and($created->billingRules()->count())->toBe(0);
});

test('an owner who does not invoice yet gets the full billing screen and can declare himself billing user', function () {
    $commercial = dbAccessUser('commercial');
    $this->database->owners()->attach($commercial->id);

    $this->actingAs($commercial)->get(route('db-products.billing', $this->database, false))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('billingAbilities.is_db_manager', true)
            ->where('billingAbilities.can_manage_billing_users', true)
            ->where('eligibleBillingUsers', fn ($users) => collect($users)->contains('id', $commercial->id)));

    $this->actingAs($commercial)
        ->put(route('db-products.update-billing', $this->database, false), [
            'billing_users' => [['billing_user_id' => $commercial->id]],
        ])
        ->assertSessionHasNoErrors()
        ->assertRedirect();

    expect(DbProductBillingUser::query()
        ->where('db_product_id', $this->database->id)
        ->where('billing_user_id', $commercial->id)
        ->where('active', true)
        ->exists())->toBeTrue();
});

test('only administrators or sales representatives can become owners', function () {
    $commercial = dbAccessUser('commercial');
    $client = dbAccessUser('client');
    $this->database->owners()->attach($commercial->id);

    $this->actingAs($commercial)
        ->put(route('db-products.update', $this->database, false), ['name' => 'DDK', 'owner_ids' => [$client->id]])
        ->assertSessionHasErrors('owner_ids');

    expect($this->database->isOwnedBy($client))->toBeFalse();
});

test('a client cannot create a database', function () {
    $client = dbAccessUser('client');

    $this->actingAs($client)->get(route('db-products.create', [], false))->assertForbidden();
    $this->actingAs($client)
        ->post(route('db-products.store', [], false), ['name' => 'Interdite', 'category_mode' => 'column'])
        ->assertForbidden();
});

test('admin and dev manage and delete every database', function () {
    foreach (['admin', 'dev'] as $role) {
        $database = DbProducts::create(['name' => "Base {$role}"]);
        $user = dbAccessUser($role);

        $this->actingAs($user)->get(route('db-products.edit', $database, false))->assertOk();
        $this->actingAs($user)->delete(route('db-products.destroy', $database, false))->assertRedirect();

        expect(DbProducts::find($database->id))->toBeNull();
    }
});

test('the permissions in database are exactly the catalogue', function () {
    expect(Permission::query()->pluck('name')->sort()->values()->all())
        ->toBe(collect(PermissionCatalog::names())->sort()->values()->all());
});
