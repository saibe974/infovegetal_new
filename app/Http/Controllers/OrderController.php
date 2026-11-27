<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\OrderListingService;
use App\Services\UserManagementAuthorizationService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class OrderController extends Controller
{
    private const SORTABLE = ['id', 'created_at', 'updated_at', 'total', 'client', 'status'];

    public function __construct(
        private OrderListingService $listing,
        private UserManagementAuthorizationService $authorization,
    ) {}

    /**
     * Page « Commandes » : liste complète, filtrable et triable.
     */
    public function index(Request $request)
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($this->authorization->canViewAnyOrders($user), 403);

        $filters = $this->validateFilters($request);

        $search = trim((string) ($filters['q'] ?? ''));
        $statuses = array_values(array_unique($filters['status'] ?? []));

        // Filtres communs, hors statut : servent aussi au décompte par statut.
        $base = $this->listing->query($user);
        $this->applySearch($base, $search);
        $this->applyFilters($base, $filters);

        $statusCounts = (clone $base)
            ->setEagerLoads([])
            ->toBase()
            ->select('carts.status')
            ->selectRaw('count(*) as aggregate')
            ->groupBy('carts.status')
            ->pluck('aggregate', 'carts.status')
            ->map(fn ($count) => (int) $count);

        $query = clone $base;
        if ($statuses !== []) {
            $query->whereIn('carts.status', $statuses);
        }

        $totals = (clone $query)
            ->setEagerLoads([])
            ->toBase()
            ->select([])
            ->selectRaw('count(*) as orders_count')
            ->selectRaw('coalesce(sum(coalesce(carts.items_total, 0) + coalesce(carts.shipping_total, 0)), 0) as orders_total')
            ->first();

        $this->applySort($query, $filters['sort'] ?? null, $filters['dir'] ?? 'desc');

        $paginator = $query->paginate(30)->withQueryString()
            ->through(fn ($cart) => $this->listing->present($cart));

        return Inertia::render('orders/index', [
            'q' => $search !== '' ? $search : null,
            'filters' => [
                'status' => $statuses,
                'invoiced' => $filters['invoiced'] ?? null,
                'from' => $filters['from'] ?? null,
                'to' => $filters['to'] ?? null,
            ],
            'statusCounts' => $statusCounts,
            'summary' => [
                'count' => (int) ($totals->orders_count ?? 0),
                'total' => round((float) ($totals->orders_total ?? 0), 2),
            ],
            'collection' => Inertia::scroll(fn () => JsonResource::collection($paginator)),
        ]);
    }

    /**
     * Export CSV des commandes correspondant aux filtres courants.
     */
    public function export(Request $request)
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($this->authorization->canViewAnyOrders($user), 403);

        $filters = $this->validateFilters($request);
        $statuses = array_values(array_unique($filters['status'] ?? []));

        $query = $this->listing->query($user)->setEagerLoads(['user' => fn ($q) => $q->select('id', 'name', 'email')])->withSum('products as items_count', 'cart_product.quantity');
        $this->applySearch($query, trim((string) ($filters['q'] ?? '')));
        $this->applyFilters($query, $filters);
        if ($statuses !== []) {
            $query->whereIn('carts.status', $statuses);
        }
        $this->applySort($query, $filters['sort'] ?? null, $filters['dir'] ?? 'desc');

        $filename = 'commandes_'.now()->format('Y_m_d_His').'.csv';

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['ID', 'Client', 'Email', 'Statut', 'Articles', 'Sous-total', 'Transport', 'Total', 'Facturée', 'Créée le', 'Mise à jour le', 'Commentaire'], ';');

            $query->chunk(500, function ($carts) use ($out) {
                foreach ($carts as $cart) {
                    $items = round((float) ($cart->items_total ?? 0), 2);
                    $shipping = round((float) ($cart->shipping_total ?? 0), 2);
                    fputcsv($out, [
                        $cart->id,
                        $cart->user?->name,
                        $cart->user?->email,
                        $cart->status,
                        (int) ($cart->items_count ?? 0),
                        number_format($items, 2, ',', ''),
                        number_format($shipping, 2, ',', ''),
                        number_format($items + $shipping, 2, ',', ''),
                        $cart->is_invoiced ? 'oui' : 'non',
                        optional($cart->created_at)->format('d/m/Y H:i'),
                        optional($cart->updated_at)->format('d/m/Y H:i'),
                        $cart->comment,
                    ], ';');
                }
            });

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateFilters(Request $request): array
    {
        return $request->validate([
            'q' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'array'],
            'status.*' => ['string', Rule::in(OrderListingService::STATUSES)],
            'invoiced' => ['nullable', Rule::in(['yes', 'no'])],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'sort' => ['nullable', Rule::in(self::SORTABLE)],
            'dir' => ['nullable', Rule::in(['asc', 'desc'])],
        ]);
    }

    private function applySearch(Builder $query, string $search): void
    {
        if ($search === '') {
            return;
        }

        $id = ltrim($search, '#');

        $query->where(function (Builder $q) use ($search, $id) {
            if (ctype_digit($id)) {
                $q->where('carts.id', (int) $id);
            }
            $q->orWhere('carts.comment', 'like', '%'.$search.'%')
                ->orWhereHas('user', fn (Builder $u) => $u
                    ->where('name', 'like', '%'.$search.'%')
                    ->orWhere('email', 'like', '%'.$search.'%'));
        });
    }

    /**
     * @param  array<string, mixed>  $filters
     */
    private function applyFilters(Builder $query, array $filters): void
    {
        if (($filters['invoiced'] ?? null) === 'yes') {
            $query->has('documents');
        } elseif (($filters['invoiced'] ?? null) === 'no') {
            $query->doesntHave('documents');
        }

        if (! empty($filters['from'])) {
            $query->whereDate('carts.updated_at', '>=', $filters['from']);
        }
        if (! empty($filters['to'])) {
            $query->whereDate('carts.updated_at', '<=', $filters['to']);
        }
    }

    private function applySort(Builder $query, ?string $sort, string $dir): void
    {
        match ($sort) {
            'total' => $query->orderByRaw('(coalesce(carts.items_total, 0) + coalesce(carts.shipping_total, 0)) '.$dir),
            'client' => $query->orderBy(
                User::query()->select('name')->whereColumn('users.id', 'carts.user_id')->limit(1),
                $dir,
            ),
            'id', 'created_at', 'updated_at', 'status' => $query->orderBy('carts.'.$sort, $dir),
            default => $query->orderByDesc('carts.updated_at'),
        };

        $query->orderByDesc('carts.id');
    }
}
