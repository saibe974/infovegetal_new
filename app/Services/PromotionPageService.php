<?php

namespace App\Services;

use App\Domain\Promotions\Enums\PromotionStatus;
use App\Domain\Promotions\Enums\PromotionVisibility;
use App\Models\Product;
use App\Models\Promotion;
use App\Models\PromotionCoupon;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

final class PromotionPageService
{
    /**
     * Roles allowing the direct parent of an active audience member to view a targeted offer, read only:
     * no coupon display or use, never a mailing recipient. Guests are always excluded.
     */
    private const PARENT_VIEWER_ROLES = ['commercial', 'client', 'group'];

    public function canVisit(Promotion $promotion, ?User $user): bool
    {
        return $promotion->isLiveAt() && $this->hasAudienceAccess($promotion, $user);
    }

    /**
     * A scheduled offer opens early, as a countdown preview, to its managers and to whoever will be able to
     * visit it once it starts (same visibility rules, checked at the start date). Coupons stay hidden to non managers.
     */
    public function canPreviewScheduled(Promotion $promotion, ?User $user): bool
    {
        if ($promotion->effectiveStatusAt() !== PromotionStatus::Scheduled || ! $promotion->starts_at) {
            return false;
        }

        return (bool) $user?->can('update', $promotion)
            || ($promotion->isLiveAt($promotion->starts_at) && $this->hasAudienceAccess($promotion, $user));
    }

    private function hasAudienceAccess(Promotion $promotion, ?User $user): bool
    {
        return match ($promotion->visibility) {
            PromotionVisibility::Public, PromotionVisibility::Unlisted => true,
            PromotionVisibility::Authenticated => $user && $user->active,
            PromotionVisibility::Targeted => $user && $user->active
                && ($this->isAudienceMember($promotion, $user) || $this->isParentViewer($promotion, $user)),
        };
    }

    public function isAudienceMember(Promotion $promotion, ?User $user): bool
    {
        return $user !== null && $promotion->audienceUsers()->whereKey($user->id)->exists();
    }

    /** Direct parent (not further ancestors) of at least one active audience member, with an allowed role. */
    public function isParentViewer(Promotion $promotion, ?User $user): bool
    {
        return $this->mayViewAsParent($user)
            && $promotion->audienceUsers()->where('users.parent_id', $user->id)->where('users.active', true)->exists();
    }

    private function mayViewAsParent(?User $user): bool
    {
        return $user !== null && $user->active && ! $user->hasRole('guest') && $user->hasAnyRole(self::PARENT_VIEWER_ROLES);
    }

    public function listedQuery(?User $user, PromotionStatus $status = PromotionStatus::Active): Builder
    {
        return Promotion::query()->effectiveStatus($status)
            ->where(function (Builder $query) use ($user): void {
                $query->where('visibility', PromotionVisibility::Public);
                if ($user?->active) {
                    $query->orWhere('visibility', PromotionVisibility::Authenticated)
                        ->orWhere(fn (Builder $q) => $q->where('visibility', PromotionVisibility::Targeted)
                            ->whereHas('audienceUsers', function (Builder $audience) use ($user): void {
                                $audience->where(function (Builder $who) use ($user): void {
                                    $who->where('users.id', $user->id);
                                    if ($this->mayViewAsParent($user)) {
                                        $who->orWhere(fn (Builder $child) => $child->where('users.parent_id', $user->id)->where('users.active', true));
                                    }
                                });
                            }));
                }
            });
    }

    public function visibleProducts(Promotion $promotion): Collection
    {
        return $promotion->products()->with('media')->get()->filter(function (Product $product): bool {
            if (! $product->active || $product->available_until?->isPast()) {
                return false;
            }

            return $product->isOrderableAt() || ($product->availabilityStatusAt() === 'upcoming' && $product->pivot->show_before_availability);
        })->values();
    }

    /** Visible products flagged "mis en avant", in their promotion order. */
    public function featuredProducts(Promotion $promotion): Collection
    {
        return $this->visibleProducts($promotion)->filter(fn (Product $product) => (bool) $product->pivot->featured)->values();
    }

    /** @param bool $withCoupons false for a parent viewing a targeted offer: codes they cannot use stay hidden. */
    public function data(Promotion $promotion, bool $withCoupons = true): array
    {
        // Explicit public fields only: never serialize the manager model, purchasing prices or margins.
        return [
            'title' => $promotion->presentation_title ?: $promotion->title,
            'body' => $promotion->presentation_body,
            'terms' => $promotion->terms,
            'banner' => $promotion->bannerUrl(),
            'url' => route('offers.show', $promotion->slug),
            'ends_at' => $promotion->ends_at?->toIso8601String(),
            'products' => $this->visibleProducts($promotion)->map(fn (Product $product) => [
                'id' => $product->id,
                'title' => $product->pivot->custom_title ?: $product->name,
                'description' => $product->pivot->custom_description,
                'image' => $product->getFirstMediaUrl('images', 'thumb') ?: $product->getFirstMediaUrl('images') ?: $this->safeImageUrl($product->img_link),
                'featured' => (bool) $product->pivot->featured,
                'available_from' => $product->available_from?->toIso8601String(),
                'orderable' => $product->isOrderableAt(),
                'url' => $product->isOrderableAt() ? route('products.show', $product) : null,
            ])->all(),
            'coupons' => $withCoupons && $promotion->show_coupons ? $promotion->coupons()->where('active', true)->get()
                ->filter(fn (PromotionCoupon $coupon) => ! $coupon->effective_starts_at?->isFuture() && ! $coupon->effective_ends_at?->isPast())
                ->map(fn (PromotionCoupon $coupon) => [
                    'code' => $coupon->code,
                    'discount_type' => $coupon->discount_type->value,
                    'discount_value' => $coupon->discount_value,
                    'scope' => $coupon->scope->value,
                    'minimum_order_ht' => $coupon->minimum_order_ht,
                    'maximum_discount_ht' => $coupon->maximum_discount_ht,
                    'stackable_with_promo_price' => $coupon->stackable_with_promo_price,
                    'usage_limit_per_customer' => $coupon->usage_limit_per_customer,
                    'ends_at' => $coupon->effective_ends_at?->toIso8601String(),
                ])->values()->all() : [],
        ];
    }

    private function safeImageUrl(?string $url): ?string
    {
        return $url && (preg_match('#^https?://#i', $url) || (str_starts_with($url, '/') && ! str_starts_with($url, '//'))) ? $url : null;
    }

    public function publicationErrors(Promotion $promotion): array
    {
        $errors = [];
        if ($promotion->ends_at?->isPast()) {
            $errors[] = 'La date de fin est déjà passée.';
        }
        if ($promotion->starts_at && $promotion->ends_at && $promotion->ends_at->lte($promotion->starts_at)) {
            $errors[] = 'La date de fin doit être postérieure au début.';
        }
        if (! filled($promotion->presentation_body) && ! $promotion->products()->where('active', true)->exists()
            && ! ($promotion->show_coupons && $promotion->coupons()->where('active', true)->exists())) {
            $errors[] = 'Ajoutez un texte de présentation, une sélection active ou des coupons affichables.';
        }
        if ($promotion->visibility === PromotionVisibility::Targeted && ! $promotion->audienceUsers()->where('active', true)->exists()) {
            $errors[] = 'Une promotion ciblée nécessite une audience active.';
        }
        if ($promotion->status === PromotionStatus::Cancelled) {
            $errors[] = 'Cette promotion a été annulée.';
        }

        return $errors;
    }
}
