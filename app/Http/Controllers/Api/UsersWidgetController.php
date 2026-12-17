<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\LoginLog;
use App\Models\User;
use App\Services\UserManagementAuthorizationService;
use App\Support\WidgetLimit;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Widget dashboard « Utilisateurs » : même périmètre et même recherche que la page users/index.
 */
class UsersWidgetController extends Controller
{
    public function index(Request $request, UserManagementAuthorizationService $authorization): JsonResponse
    {
        $this->authorize('viewAny', User::class);

        $query = User::query()->with(['roles', 'permissions', 'usersMeta' => fn ($q) => $q->where('key', 'logo')]);
        $authorization->scopeManageableUsers($request->user(), $query);

        $tokens = preg_split('/\s+/', trim((string) $request->get('q', '')), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        if ($tokens !== []) {
            $query->where(function ($q) use ($tokens) {
                if (count($tokens) === 1 && ctype_digit($tokens[0])) {
                    $q->where('id', (int) $tokens[0]);
                }
                $q->orWhere(function ($qq) use ($tokens) {
                    foreach ($tokens as $token) {
                        $qq->where('name', 'like', '%'.$token.'%');
                    }
                });
            });
        }

        $total = (clone $query)->count();

        $query->select('users.*')->addSelect([
            'last_login_at' => LoginLog::query()
                ->select('login_at')
                ->whereColumn('login_logs.user_id', 'users.id')
                ->orderByDesc('login_at')
                ->limit(1),
        ]);

        match ($request->get('sort')) {
            'name' => $query->orderBy('name'),
            'recent' => $query->orderByDesc('created_at')->orderByDesc('id'),
            // Défaut : dernière connexion, les comptes jamais connectés à la fin.
            default => $query->orderByRaw('last_login_at IS NULL')->orderByDesc('last_login_at')->orderByDesc('id'),
        };

        $limit = WidgetLimit::from($request);
        $users = $query->limit($limit)->get();
        $items = UserResource::collection($users)->resolve();
        foreach ($users->values() as $i => $user) {
            $items[$i]['last_login_at'] = $user->last_login_at ? Carbon::parse($user->last_login_at)->toISOString() : null;
        }

        return response()->json([
            'items' => $items,
            'total' => $total,
            // Pas de substitution en cascade : le front masque le bouton pendant une substitution.
            'can_impersonate' => ! $request->user()->isImpersonated(),
        ]);
    }
}
