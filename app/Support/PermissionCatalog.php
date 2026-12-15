<?php

namespace App\Support;

/**
 * The only permissions the application checks. Naming: domain.action[.scope],
 * scope being "own" (what the user works on), "branch" (his user subtree) or "all".
 *
 * Roles admin and dev are global by code (hasRole) for users, databases and orders;
 * they still receive the whole catalogue (admin: all but features.preview).
 *
 * A name added here must also be created by a migration and granted where needed.
 */
final class PermissionCatalog
{
    /**
     * @var array<string, string>
     */
    public const PERMISSIONS = [
        // Users of the user's branch (subtree) or of the whole application.
        'users.view.branch' => 'Voir les utilisateurs de sa branche',
        'users.view.all' => 'Voir tous les utilisateurs',
        'users.create.branch' => 'Créer des utilisateurs dans sa branche',
        'users.create.all' => 'Créer des utilisateurs partout',
        'users.create.children' => 'Créer des utilisateurs directement sous soi',
        'users.update.branch' => 'Modifier les utilisateurs de sa branche',
        'users.update.all' => 'Modifier tous les utilisateurs',
        'users.delete.branch' => 'Supprimer les utilisateurs de sa branche',
        'users.delete.all' => 'Supprimer tous les utilisateurs',
        'users.move.branch' => 'Déplacer les utilisateurs dans sa branche',
        'users.move.all' => 'Déplacer tous les utilisateurs',
        'users.assign_roles.branch' => 'Attribuer des rôles dans sa branche',
        'users.assign_roles.all' => 'Attribuer des rôles partout',
        'users.assign_permissions.branch' => 'Attribuer des permissions dans sa branche',
        'users.assign_permissions.all' => 'Attribuer des permissions partout',
        'users.impersonate.branch' => 'Prendre la place des utilisateurs de sa branche',
        'users.impersonate.all' => 'Prendre la place de tout utilisateur',
        'users.databases.assign' => 'Rattacher des bases aux utilisateurs de sa branche',

        // Product databases. "own": those he owns, invoices, or manages by delegation.
        'db_products.create' => 'Créer une base (il en devient propriétaire)',
        'db_products.manage.own' => 'Gérer ses bases (propriétaire, facturant, vendeur délégué)',
        'db_products.manage.all' => 'Gérer toutes les bases',
        'db_products.billing.manage_sellers' => 'Gérer les vendeurs des bases où il facture ou vend',
        'db_products.billing.delegate_manage' => 'Déléguer la gestion d\'une base à un vendeur',

        // Products and categories.
        'products.update' => 'Modifier des produits',
        'products.delete' => 'Supprimer des produits',
        'products.import' => 'Importer des produits',
        'products.export' => 'Exporter des produits',
        'products.categories.manage' => 'Gérer les catégories',

        // Orders.
        'orders.view.branch' => 'Voir les commandes de sa branche',
        'orders.view.all' => 'Voir toutes les commandes',
        'orders.discount' => 'Appliquer une remise sur une commande',
        'orders.delete.uninvoiced' => 'Supprimer une commande non facturée',

        // Promotions.
        'promotions.view' => 'Voir les promotions',
        'promotions.manage' => 'Gérer ses promotions',
        'promotions.manage.all' => 'Gérer toutes les promotions',

        // Media (own user-meta folder in elFinder).
        'media.upload' => 'Déposer des médias',
        'media.rename' => 'Renommer des médias',
        'media.delete' => 'Supprimer des médias',

        // Features in preview, not yet open to everyone.
        'features.preview' => 'Voir les fonctions en préversion',
    ];

    /**
     * @return array<int, string>
     */
    public static function names(): array
    {
        return array_keys(self::PERMISSIONS);
    }
}
