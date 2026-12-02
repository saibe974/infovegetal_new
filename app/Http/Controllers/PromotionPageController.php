<?php

namespace App\Http\Controllers;

use App\Domain\Promotions\Enums\PromotionStatus;
use App\Domain\Promotions\Enums\PromotionVisibility;
use App\Models\Promotion;
use App\Services\PromotionPageService;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

class PromotionPageController extends Controller
{
    public function __construct(private readonly PromotionPageService $pages) {}

    public function index(Request $request): Response
    {
        $offers = $this->pages->listedQuery($request->user())->latest('published_at')->orderByDesc('id')->paginate(12)
            ->through(fn (Promotion $promotion) => [
                'title' => $promotion->presentation_title ?: $promotion->title,
                'summary' => Str::limit($promotion->presentation_body ?? '', 180),
                'url' => route('offers.show', $promotion->slug),
                'catalog_url' => $this->pages->catalogUrl($promotion),
                'banner' => $promotion->bannerUrl(),
                'ends_at' => $promotion->ends_at?->toIso8601String(),
            ]);

        // Scheduled offers open as a countdown preview to those who will see them once started.
        $upcoming = $this->pages->listedQuery($request->user(), PromotionStatus::Scheduled)
            ->orderBy('starts_at')->orderBy('id')->limit(12)->get()
            ->map(fn (Promotion $promotion) => [
                'id' => $promotion->id,
                'url' => route('offers.show', $promotion->slug),
                'catalog_url' => $this->pages->catalogUrl($promotion),
                'title' => $promotion->presentation_title ?: $promotion->title,
                'summary' => Str::limit($promotion->presentation_body ?? '', 180),
                'banner' => $promotion->bannerUrl(),
                'starts_at' => $promotion->starts_at?->toIso8601String(),
                'ends_at' => $promotion->ends_at?->toIso8601String(),
            ]);

        return $this->render($request, 'promotions/offers', ['offers' => $offers, 'upcoming' => $upcoming], (bool) $request->user());
    }

    public function show(Request $request, Promotion $promotion): Response
    {
        $user = $request->user();
        if (! $this->pages->canVisit($promotion, $user)) {
            // Not started yet: countdown preview for managers and future visitors, otherwise closed.
            abort_unless($this->pages->canPreviewScheduled($promotion, $user), 404);
            $manager = $this->pages->canManage($promotion, $user);

            return $this->render($request, 'promotions/show', [
                'offer' => $this->pages->data($promotion, $manager), 'preview' => false,
                'manageUrl' => $manager ? route('promotions.edit.publication', $promotion) : null,
                'noIndex' => true, 'startsAt' => $promotion->starts_at->toIso8601String(),
            ], true);
        }
        // A parent sees a targeted offer through an audience member: read only, without coupon codes.
        $manager = $this->pages->canManage($promotion, $user);
        $withCoupons = $manager || $promotion->visibility !== PromotionVisibility::Targeted || $this->pages->isAudienceMember($promotion, $user);

        return $this->render($request, 'promotions/show', [
            'offer' => $this->pages->data($promotion, $withCoupons), 'preview' => false,
            'manageUrl' => $manager ? route('promotions.edit.publication', $promotion) : null,
            'noIndex' => $promotion->visibility !== PromotionVisibility::Public, 'startsAt' => null,
        ], $promotion->visibility !== PromotionVisibility::Public);
    }

    public function preview(Request $request, Promotion $promotion): Response
    {
        $this->authorize('update', $promotion);

        return $this->render($request, 'promotions/show', [
            'offer' => $this->pages->data($promotion), 'preview' => true,
            'manageUrl' => route('promotions.edit.publication', $promotion), 'noIndex' => true, 'startsAt' => null,
        ], true);
    }

    private function render(Request $request, string $component, array $data, bool $noIndex): Response
    {
        $response = Inertia::render($component, $data)->toResponse($request);
        $response->headers->set('Cache-Control', 'private, no-store');
        if ($noIndex) {
            $response->headers->set('X-Robots-Tag', 'noindex, nofollow');
        }

        return $response;
    }
}
