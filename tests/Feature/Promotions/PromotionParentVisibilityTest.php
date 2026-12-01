<?php

use App\Models\Promotion;
use App\Models\User;
use App\Services\PromotionCouponApplicationService;
use App\Services\PromotionMailingService;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Role;

function parentVisibilityUser(string $role, ?User $parent = null, array $attributes = []): User
{
    $user = User::factory()->withoutTwoFactor()->create(['active' => true, 'mailing' => true, 'parent_id' => $parent?->id, ...$attributes]);
    $user->assignRole(Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']));

    return $user;
}

/** @return array{promotion: Promotion, admin: User, grandParent: User, parent: User, client: User, url: string} */
function parentVisibilityFixture(string $parentRole = 'commercial'): array
{
    $admin = parentVisibilityUser('admin');
    $grandParent = parentVisibilityUser('group');
    $parent = parentVisibilityUser($parentRole, $grandParent);
    $client = parentVisibilityUser('client', $parent);
    $promotion = Promotion::create([
        'title' => 'Offre ciblée', 'slug' => fake()->unique()->slug(), 'status' => 'active', 'visibility' => 'targeted',
        'presentation_body' => 'Pour vous.', 'show_coupons' => true, 'created_by_id' => $admin->id, 'responsible_user_id' => $admin->id,
    ]);
    $promotion->audienceUsers()->attach($client->id);
    $promotion->coupons()->create(['code' => 'CIBLE'.fake()->unique()->numerify('####'), 'discount_type' => 'percent', 'discount_value' => 10, 'scope' => 'cart', 'funded_by' => 'seller', 'active' => true]);

    return [...compact('promotion', 'admin', 'grandParent', 'parent', 'client'), 'url' => route('offers.show', $promotion->slug, false)];
}

test('the direct parent of an audience member sees the targeted offer without its coupons', function (string $role): void {
    ['parent' => $parent, 'client' => $client, 'url' => $url] = parentVisibilityFixture($role);

    $this->actingAs($client)->get($url)->assertOk()->assertInertia(fn (Assert $page) => $page->has('offer.coupons', 1));
    $this->actingAs($parent)->get($url)->assertOk()->assertInertia(fn (Assert $page) => $page->has('offer.coupons', 0));
    $this->get('/offres')->assertOk()->assertInertia(fn (Assert $page) => $page->has('offers.data', 1));
})->with(['commercial', 'group', 'client']);

test('further ancestors, guests and parents of inactive members do not see the targeted offer', function (): void {
    ['grandParent' => $grandParent, 'client' => $client, 'url' => $url] = parentVisibilityFixture();
    $this->actingAs($grandParent)->get($url)->assertNotFound();
    $this->get('/offres')->assertOk()->assertInertia(fn (Assert $page) => $page->has('offers.data', 0));

    ['parent' => $guest, 'url' => $guestUrl] = parentVisibilityFixture('guest');
    $this->actingAs($guest)->get($guestUrl)->assertNotFound();
    $this->get('/offres')->assertOk()->assertInertia(fn (Assert $page) => $page->has('offers.data', 0));

    // A guest who also holds an allowed role is still excluded.
    $guest->assignRole(Role::firstOrCreate(['name' => 'commercial', 'guard_name' => 'web']));
    $this->actingAs($guest->fresh())->get($guestUrl)->assertNotFound();

    ['parent' => $parent, 'client' => $inactive, 'url' => $inactiveUrl] = parentVisibilityFixture();
    $inactive->update(['active' => false]);
    $this->actingAs($parent)->get($inactiveUrl)->assertNotFound();

    ['parent' => $inactiveParent, 'url' => $inactiveParentUrl] = parentVisibilityFixture();
    $inactiveParent->update(['active' => false]);
    $this->actingAs($inactiveParent->fresh())->get($inactiveParentUrl)->assertNotFound();
});

test('a parent cannot use the coupons of a targeted offer', function (): void {
    ['promotion' => $promotion, 'parent' => $parent] = parentVisibilityFixture();

    expect(fn () => app(PromotionCouponApplicationService::class)->evaluate($promotion->coupons()->firstOrFail(), $parent, collect(), 0.0))
        ->toThrow(ValidationException::class);
});

test('parents are never added to the mailing recipients', function (): void {
    Mail::fake();
    ['promotion' => $promotion, 'admin' => $admin, 'client' => $client] = parentVisibilityFixture();
    $mailing = $promotion->mailings()->create(['name' => 'Annonce', 'subject' => 'Offre', 'body' => 'Bonjour']);

    app(PromotionMailingService::class)->prepare($mailing, $admin, null);

    expect($mailing->recipients()->pluck('user_id')->all())->toBe([$client->id]);
});

test('a scheduled targeted offer opens as a countdown preview to its future visitors and managers only', function (): void {
    ['promotion' => $promotion, 'admin' => $admin, 'grandParent' => $grandParent, 'parent' => $parent, 'client' => $client, 'url' => $url] = parentVisibilityFixture();
    $promotion->update(['status' => 'scheduled', 'starts_at' => now()->addHours(3)]);
    $startsAt = $promotion->fresh()->starts_at->toIso8601String();

    // Future visitors: countdown, coupons hidden until the start.
    foreach ([$client, $parent] as $viewer) {
        $this->actingAs($viewer)->get($url)->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertInertia(fn (Assert $page) => $page->where('startsAt', $startsAt)->has('offer.coupons', 0)->where('manageUrl', null));
    }
    // Manager (not in the audience): countdown with a link back to management. Coupons start with the promotion,
    // so none is displayable before it opens, even to a manager.
    $this->actingAs($admin)->get($url)->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('startsAt', $startsAt)->has('offer.coupons', 0)->where('manageUrl', route('promotions.edit.publication', $promotion)));
    // Outsiders stay out, and the countdown never leaks a coupon through the listing.
    $this->actingAs($grandParent)->get($url)->assertNotFound();
    $this->get('/offres')->assertInertia(fn (Assert $page) => $page->has('upcoming', 0));
    auth()->logout();
    $this->get($url)->assertNotFound();

    // Once started, the audience member gets the live page with coupons.
    $this->travel(181)->minutes();
    $this->actingAs($client)->get($url)->assertOk()->assertInertia(fn (Assert $page) => $page->where('startsAt', null)->has('offer.coupons', 1));
});
