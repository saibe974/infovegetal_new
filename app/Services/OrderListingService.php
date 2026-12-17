<?php

namespace App\Services;

use App\Models\Cart;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

/**
 * Requête et mise en forme communes à la liste des commandes
 * (widget du dashboard et page « Commandes »).
 */
class OrderListingService
{
    public const STATUSES = ['current', 'processing', 'delivering', 'delivered', 'closed', 'processed'];

    public function __construct(private UserManagementAuthorizationService $authorization) {}

    /**
     * Recherche de la page « Commandes » : numéro (#12), commentaire, nom ou email du client.
     */
    public function search(Builder $query, string $search): void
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
     * Commandes visibles par l'utilisateur, avec les relations utiles à l'affichage.
     */
    public function query(User $user): Builder
    {
        $query = Cart::query()
            ->select(['carts.id', 'carts.user_id', 'carts.status', 'carts.comment', 'carts.items_total', 'carts.shipping_total', 'carts.created_at', 'carts.updated_at'])
            ->with([
                'user:id,name,email',
                'products' => function ($q) {
                    $q->select([
                        'products.id',
                        'products.name',
                        'products.ref',
                        'products.db_products_id',
                        'products.price',
                        'products.price_floor',
                        'products.price_roll',
                        'products.price_promo',
                        'products.cond',
                        'products.floor',
                        'products.roll',
                    ]);
                },
            ])
            ->withExists('documents as is_invoiced');

        $this->authorization->scopeManageableOrders($user, $query);

        return $query;
    }

    /**
     * Ajoute le total calculé et le nom du PDF à une commande.
     */
    public function present(Cart $cart): Cart
    {
        $itemsTotal = round((float) ($cart->items_total ?? 0), 2);
        $shippingTotal = round((float) ($cart->shipping_total ?? 0), 2);
        $cart->computed_total = round($itemsTotal + $shippingTotal, 2);

        $orderNumber = str_pad((string) $cart->id, 5, '0', STR_PAD_LEFT);
        $date = optional($cart->created_at)->format('Y_m_d')
            ?: optional($cart->updated_at)->format('Y_m_d')
            ?: now()->format('Y_m_d');
        $cart->pdf_filename = $orderNumber.'_'.$date.'.pdf';

        return $cart;
    }
}
