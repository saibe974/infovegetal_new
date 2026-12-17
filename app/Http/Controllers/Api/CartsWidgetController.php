<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\OrderListingService;
use App\Services\UserManagementAuthorizationService;
use App\Support\WidgetLimit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Widget dashboard « Commandes » : même périmètre et même recherche que la page Commandes,
 * filtre de statut optionnel, les plus récemment modifiées d'abord.
 */
class CartsWidgetController extends Controller
{
    public function index(
        Request $request,
        OrderListingService $listing,
        UserManagementAuthorizationService $authorization,
    ): JsonResponse {
        $user = $request->user();
        abort_unless($authorization->canViewAnyOrders($user), 403);

        $query = $listing->query($user);
        $listing->search($query, trim((string) $request->get('q', '')));

        $status = $request->get('status');
        if (is_string($status) && in_array($status, OrderListingService::STATUSES, true)) {
            $query->where('carts.status', $status);
        }

        $total = (clone $query)->setEagerLoads([])->count();

        $carts = $query->orderByDesc('carts.updated_at')
            ->orderByDesc('carts.id')
            ->limit(WidgetLimit::from($request, 10))
            ->get()
            ->map(fn ($cart) => $listing->present($cart));

        return response()->json([
            'items' => $carts->values()->all(),
            'total' => $total,
        ]);
    }
}
