<?php

namespace App\Http\Controllers\Api;

use App\Domain\Promotions\Enums\PromotionStatus;
use App\Http\Controllers\Controller;
use App\Models\Promotion;
use App\Services\PromotionAuthorizationService;
use App\Services\PromotionPageService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Widget dashboard « Promotions » : promotions en cours puis programmées.
 *
 * - gestionnaires (droit viewAny) : promotions visibles dans le module, liens vers l'édition ;
 * - autres utilisateurs : offres qui leur sont ouvertes, liens vers la page publique.
 */
class PromotionsWidgetController extends Controller
{
    public function __construct(
        private readonly PromotionAuthorizationService $authorization,
        private readonly PromotionPageService $pages,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $limit = min(50, max(1, (int) $request->get('limit', 8)));
        $manage = $user->can('viewAny', Promotion::class);

        $query = function (PromotionStatus $status) use ($user, $manage): Builder {
            if (! $manage) {
                return $this->pages->listedQuery($user, $status);
            }

            $query = Promotion::query()->with('responsible:id,name')->effectiveStatus($status);
            $this->authorization->scopeVisible($user, $query);

            return $query;
        };

        // ?status=active|scheduled restreint la liste ; par défaut, les deux.
        $status = in_array($request->get('status'), ['active', 'scheduled'], true) ? $request->get('status') : 'all';
        $active = $query(PromotionStatus::Active);
        $scheduled = $query(PromotionStatus::Scheduled);
        if ($status === 'scheduled') {
            $active->whereRaw('1 = 0');
        }
        if ($status === 'active') {
            $scheduled->whereRaw('1 = 0');
        }
        $total = (clone $active)->count() + (clone $scheduled)->count();

        $items = $active->orderByRaw('ends_at is null')->orderBy('ends_at')->orderByDesc('id')->limit($limit)->get();
        if ($items->count() < $limit && $status !== 'active') {
            $items = $items->concat(
                $scheduled->orderBy('starts_at')->orderBy('id')->limit($limit - $items->count())->get()
            );
        }

        return response()->json([
            'mode' => $manage ? 'manage' : 'offers',
            'items' => $items->map(function (Promotion $promotion) use ($manage): array {
                $status = $promotion->effectiveStatusAt();
                $live = $status === PromotionStatus::Active;

                return [
                    'id' => $promotion->id,
                    'title' => $manage ? $promotion->title : ($promotion->presentation_title ?: $promotion->title),
                    'status' => $status->value,
                    'starts_at' => $promotion->starts_at?->toIso8601String(),
                    'ends_at' => $promotion->ends_at?->toIso8601String(),
                    'banner_url' => $promotion->bannerUrl(),
                    'responsible' => $manage ? $promotion->responsible?->name : null,
                    // Une offre programmée n'a pas encore de page publique ouverte.
                    'url' => $manage
                        ? route('promotions.edit.general', $promotion, false)
                        : ($live ? route('offers.show', $promotion->slug, false) : null),
                ];
            })->values()->all(),
            'total' => $total,
        ]);
    }
}
