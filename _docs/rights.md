# Droits : rôles, permissions, bases

Mis à jour le 2026-12-15.

Trois mécanismes, chacun pour une question :

| Question | Mécanisme | Où |
|---|---|---|
| Qui a quel **type** d'accès ? | Rôles et permissions Spatie | [PermissionCatalog](../app/Support/PermissionCatalog.php) |
| **Sur quels utilisateurs ?** | Arbre des utilisateurs (portée `branch` ou `all`) | [UserManagementAuthorizationService](../app/Services/UserManagementAuthorizationService.php) |
| **Sur quelles bases ?** | Propriétaires, facturants et vendeurs de la base | [DbProductsPolicy](../app/Policies/DbProductsPolicy.php) |

## Permissions

- La seule liste fait foi : `App\Support\PermissionCatalog`. Le seeder, l'écran
  Rôles et permissions et un test (`DbProductsAccessTest`) s'y alignent.
- Nommage : `domaine.action[.portée]`, portée `own` (ce sur quoi il travaille),
  `branch` (sa descendance) ou `all`.
- Ajouter une permission : la mettre au catalogue, la créer et l'attribuer par une
  migration, la tester dans le code. Une permission vérifiée nulle part n'existe pas.
- `admin` et `dev` sont globaux par le code ; ils reçoivent quand même tout le
  catalogue (`admin` sans `features.preview`).

## Bases produits

`db_product_user` ne dit plus qu'une chose : l'utilisateur est rattaché à la base
(catalogue et conditions de prix dans `attributes`). Les anciens drapeaux
`can_access`, `can_buy`, `can_invoice`, `can_sell`, `can_manage` sont supprimés.

| Rôle sur la base | Source | Peut |
|---|---|---|
| Propriétaire | `db_product_owner` | tout, dont **supprimer** et choisir les autres propriétaires |
| Facturant actif | `db_product_billing_user` | gérer : fiche, mapping, import, facturants, vendeurs |
| Vendeur délégué | `db_product_seller_user.can_manage` | comme un facturant |
| Vendeur | `db_product_seller_user` | ouvrir la facturation, ses seules conditions |
| Client rattaché | `db_product_user` | voir le catalogue et commander |

- Hors `admin`, `dev` et `db_products.manage.all`, il faut en plus la permission
  `db_products.manage.own` (rôles commercial et fournisseur).
- Créer une base demande `db_products.create` ; le créateur en devient propriétaire
  et, si son rôle peut facturer (admin, dev, commercial…), facturant. Un fournisseur
  qui crée une base n'en est que propriétaire. Le facturant peut se retirer ensuite.
- Une base sans propriétaire ne peut être supprimée que par `admin`, `dev` ou
  `db_products.manage.all`.
- Seuls les administrateurs et commerciaux peuvent être propriétaires (même liste
  que les facturants possibles).
