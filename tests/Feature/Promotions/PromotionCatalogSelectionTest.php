<?php

use App\Models\Product;
use App\Models\Promotion;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Role;

function catalogSelectionUser(string $role, array $attributes = []): User
{
    $user = User::factory()->withoutTwoFactor()->create(['active' => true, ...$attributes]);
    $user->assignRole(Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']));

    return $user;
}

function catalogSelectionProduct(string $name): Product
{
    return Product::create([
        'name' => $name, 'sku' => fake()->unique()->numerify('SKU########'), 'ref' => fake()->unique()->numerify('REF########'),
        'ean13' => fake()->unique()->numerify('#############'), 'price' => 42, 'active' => true,
    ]);
}

/** @return array{promotion: Promotion, featured: Product, other: Product, outside: Product} */
function catalogSelectionFixture(array $attributes = []): array
{
    $owner = catalogSelectionUser('admin');
    $promotion = Promotion::create([
        'title' => 'Sélection de Noël', 'slug' => fake()->unique()->slug(), 'status' => 'active', 'visibility' => 'public',
        'presentation_body' => 'Pour les fêtes.', 'created_by_id' => $owner->id, 'responsible_user_id' => $owner->id, ...$attributes,
    ]);
    $featured = catalogSelectionProduct('Sapin Nordmann');
    $other = catalogSelectionProduct('Houx panaché');
    $outside = catalogSelectionProduct('Olivier');
    $promotion->products()->attach($featured->id, ['position' => 1, 'featured' => true, 'custom_description' => 'Le roi des forêts']);
    $promotion->products()->attach($other->id, ['position' => 2, 'featured' => false]);

    return compact('promotion', 'featured', 'other', 'outside');
}

test('the catalogue promotes selections in a banner, hidden once its filter is active', function (): void {
    ['promotion' => $promotion, 'featured' => $featured, 'other' => $other] = catalogSelectionFixture();

    // Unfiltered catalogue: the selection is promoted with its featured products, never its coupons.
    $this->get(route('products.index', [], false))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->has('collection.data', 3)
            ->where('selection', null)
            ->has('selections', 1)
            ->where('selections.0.slug', $promotion->slug)
            ->where('selections.0.title', 'Sélection de Noël')
            ->where('selections.0.url', route('offers.show', $promotion->slug))
            ->where('selections.0.starts_at', null)
            ->has('selections.0.featured', 1)
            ->where('selections.0.featured.0.title', 'Sapin Nordmann')
            ->where('selections.0.featured.0.description', 'Le roi des forêts')
            ->missing('selections.0.coupons'));

    // Filtered on it: only its products, an active filter chip, and no banner for it any more.
    $this->get(route('products.index', ['selection' => $promotion->slug], false))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->has('collection.data', 2)
            ->where('collection.data.0.id', $other->id)->where('collection.data.1.id', $featured->id)
            ->where('filters.selection', $promotion->slug)
            ->where('selection', ['slug' => $promotion->slug, 'title' => 'Sélection de Noël'])
            ->has('selections', 0));

    // Search stays inside the selection.
    $this->get(route('products.index', ['selection' => $promotion->slug, 'q' => 'Houx'], false))
        ->assertInertia(fn (Assert $page) => $page->has('collection.data', 1)->where('collection.data.0.id', $other->id));
    // The offer page and listing link to it.
    $catalogUrl = route('products.index', ['selection' => $promotion->slug]);
    $this->get(route('offers.show', $promotion->slug, false))->assertInertia(fn (Assert $page) => $page->where('offer.catalog_url', $catalogUrl));
    $this->get('/offres')->assertInertia(fn (Assert $page) => $page->where('offers.data.0.catalog_url', $catalogUrl));
});

test('a selection the user may not see is ignored', function (): void {
    ['promotion' => $targeted] = catalogSelectionFixture(['visibility' => 'targeted']);
    ['promotion' => $draft] = catalogSelectionFixture(['status' => 'draft']);
    $client = catalogSelectionUser('client');

    foreach ([$targeted, $draft] as $promotion) {
        $this->actingAs($client)->get(route('products.index', ['selection' => $promotion->slug], false))->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('selection', null)->where('filters.selection', null)->has('selections', 0));
    }
    $this->get(route('products.index', ['selection' => 'inconnue'], false))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('selection', null));

    // Once in the audience, the targeted selection applies.
    $targeted->audienceUsers()->attach($client->id);
    $this->get(route('products.index', [], false))
        ->assertInertia(fn (Assert $page) => $page->has('selections', 1)->where('selections.0.slug', $targeted->slug));
    $this->get(route('products.index', ['selection' => $targeted->slug], false))
        ->assertInertia(fn (Assert $page) => $page->where('filters.selection', $targeted->slug)->where('selection.title', 'Sélection de Noël'));
});

test('live selections come first, then scheduled ones with their start date for the countdown', function (): void {
    ['promotion' => $scheduled] = catalogSelectionFixture(['status' => 'scheduled', 'starts_at' => now()->addDay()]);
    ['promotion' => $live] = catalogSelectionFixture();
    ['promotion' => $unlisted] = catalogSelectionFixture(['visibility' => 'unlisted']);

    $this->get(route('products.index', [], false))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->has('selections', 2)
            ->where('selections.0.slug', $live->slug)->where('selections.0.starts_at', null)
            ->where('selections.1.slug', $scheduled->slug)->where('selections.1.starts_at', $scheduled->starts_at->toIso8601String()));
    // The scheduled selection can already filter the catalogue (countdown preview rules).
    $this->get(route('products.index', ['selection' => $scheduled->slug], false))
        ->assertInertia(fn (Assert $page) => $page->where('filters.selection', $scheduled->slug)->has('collection.data', 2)
            ->has('selections', 1)->where('selections.0.slug', $live->slug));
});
