# Front : règles communes

Une action = un composant = une icône, partout. Le modèle est la page
**Commandes** ([pages/orders/index.tsx](../resources/js/pages/orders/index.tsx)).
Avant d'écrire un bouton, une barre ou une confirmation, cherchez la brique ici.

Sommaire : [Barre de liste](#barre-de-liste) · [En-tête de page](#en-tête-de-page) ·
[Onglets de sections](#onglets-de-sections) · [Ordre des options](#ordre-des-options) ·
[Colonnes](#colonnes) · [Boutons d'action](#boutons-daction) ·
[Actions de ligne](#actions-de-ligne) · [Suppression](#suppression) ·
[Confirmation](#confirmation) ·
[Icônes](#icônes) · [Filtres](#filtres) · [Sticky](#sticky) ·
[Sauvegarde](#sauvegarde) · [Apparence et modèles](#apparence-et-modèles) ·
[Reste à harmoniser](#reste-à-harmoniser)

---

## Barre de liste

`ListToolbar` ([components/list-toolbar.tsx](../resources/js/components/list-toolbar.tsx))

- `search` : le `SearchSelect`, **à gauche**, il prend toute la place disponible.
- `children` : les options, **à droite**, dans l'[ordre standard](#ordre-des-options).
- Accepte toutes les props de `StickyBar` (voir [Sticky](#sticky)).
- Pas de titre `<h1>` sur une page liste : c'est le fil d'Ariane qui la nomme.

Utilisée par : Commandes, Produits, Utilisateurs, Transporteurs, Tags, Catégories,
Bases produits, Promotions.

## En-tête de page

`PageHeader` ([components/page-header.tsx](../resources/js/components/page-header.tsx)) :
formulaires et fiches. Pendant de la [Barre de liste](#barre-de-liste).

- Ordre : retour `BackIcon` · `leading` (drapeau…) · **titre** (`h1`, `text-xl`) + `badge`
  · `description` dessous · `nav` ([Onglets](#onglets-de-sections)) · actions à droite.
- `back` : URL de la liste parente (de préférence), `'history'` (défaut) ou `false`.
- Actions : `ButtonsActions` ; Enregistrer d'un formulaire = `save="submit"`
  (+ `saveForm` si le bouton est hors du `<form>`), voir [Boutons d'action](#boutons-daction).
- Sticky par défaut ; `sticky={false}` quand une autre barre porte les actions
  (formulaire utilisateur : `UserFormToolbar`).
- Pas de texte « Modifications non enregistrées » : le halo du bouton suffit ([Sauvegarde](#sauvegarde)).

Utilisé par : fiches Commande et Utilisateur, formulaires Transporteur, Produit,
Utilisateur, Modification groupée, Panier, Bases produits (`DatabaseStickyBar`),
Promotions (`PromotionPageHeader`), Réglages (layout).

## Onglets de sections

`SectionNav` ([components/section-nav.tsx](../resources/js/components/section-nav.tsx)), placé dans le `nav` du
[PageHeader](#en-tête-de-page). Onglet actif souligné ; `href` (page) ou `onSelect`
(même page) ; sans les deux, onglet grisé avec `unavailableTitle`.

Utilisé par : Promotions (`PromotionWorkspaceNav`), Bases produits, Réglages.

## Ordre des options

De gauche à droite, dans la barre :

1. `ViewModeToggle` : mode d'affichage (tableau, liste, grille…).
2. `ColumnsMenu` : seulement quand la vue affichée a des colonnes ([Colonnes](#colonnes)).
3. `ButtonsActions` : actions de la page ([Boutons d'action](#boutons-daction)).

## Colonnes

- `ColumnsMenu` ([components/columns-menu.tsx](../resources/js/components/columns-menu.tsx)) :
  bouton `ColumnsIcon` dans la barre, jamais dans l'en-tête du tableau.
- `useStoredColumns(clé, défauts)` ([hooks/use-stored-columns.ts](../resources/js/hooks/use-stored-columns.ts)) :
  état mémorisé dans le localStorage. La barre et le tableau partagent la même clé
  et restent synchronisés.
- Clés en place : `ordersListColumns`, `carriersListColumns`, `dbProductsListColumns`,
  `productsTableColumns`, `usersAccordionColumns`.
- Le composant de liste exporte sa clé, ses défauts et ses libellés
  (ex. `PRODUCTS_TABLE_COLUMNS_KEY`, `productsTableColumnLabels`).

## Boutons d'action

`ButtonsActions` ([components/buttons-actions.tsx](../resources/js/components/buttons-actions.tsx))

- Bouton **icône seule**, avec `title` et `aria-label` (taille `size="icon"`).
- Ordre fixe : annuler · réinitialiser · importer · exporter · aperçu ·
  actualiser · modifier · **enregistrer** · **ajouter** · supprimer · se connecter en tant que.
- `export` : une URL (lien de téléchargement) ou une fonction (ouvre un panneau).
- `edit` : une URL (lien) ou une fonction.
- `save` : une fonction, ou `'submit'` pour soumettre le formulaire ; `saveLabel`
  pour une infobulle précise (« Appliquer à 12 produit(s) »).
- Hors barre (carte, dialog) : `SaveButton` avec `SaveIcon` + libellé.
- `add` / `addLabel` : bouton vert `AddIcon`. Pour un lien, utiliser `addButtonClass`.
- `delete` : passer par la [Suppression](#suppression) dans la fonction.
- Importer = `DialogUpload` ([components/dialog-upload.tsx](../resources/js/components/dialog-upload.tsx)),
  passé dans `import`.
- Enregistrer suit la règle [Sauvegarde](#sauvegarde).

## Actions de ligne

`RowActions` ([components/row-actions.tsx](../resources/js/components/row-actions.tsx))

- Toujours **Modifier puis Supprimer**, à droite de la ligne, en icônes seules.
- `edit` : URL (lien Inertia) ou fonction.
- `delete` : URL (`DELETE` Inertia) ou fonction, appelée **après** la
  [dialog de suppression](#suppression). Ne pas reconfirmer dans la fonction.
- `name` : affiché dans la dialog. `confirm` : surcharge du titre ou du texte.
- `children` : boutons propres à la ligne (import, facturation…), placés avant.

Utilisée par : Transporteurs, Tags, Catégories, Bases produits
(`DbProductActions`), tableau Produits, Promotions, widgets Utilisateurs et Transporteurs du dashboard.

## Suppression

Une seule dialog pour toute suppression : `confirmDelete()`
([components/confirm-dialog.tsx](../resources/js/components/confirm-dialog.tsx)).

```ts
if (await confirmDelete({ name: item.name, preference: 'deleteCarrier' })) router.delete(url, { preserveScroll: true });
```

- Titre par défaut « Supprimer cet élément ? », texte
  « « nom » sera supprimé définitivement. Cette action est irréversible. »
- Boutons : « Annuler » (focus par défaut) et « Supprimer » rouge avec `DeleteIcon`.
- Case **« Toujours demander une confirmation »** dans toute dialog de suppression.
  Décochée puis confirmée, elle désactive la dialog pour ce type de suppression :
  `confirmDelete()` résout alors `true` sans rien afficher. Décochée puis annulée,
  rien ne change. Réactivation : page Apparence, carte « Confirmations ».
- `preference` : la clé de ce type de suppression, déclarée dans `CONFIRMATION_KINDS`
  ([lib/display-preferences.ts](../resources/js/lib/display-preferences.ts)) **et**
  `AppearanceController::CONFIRMATIONS`. Sans clé : `deleteOther` (« Autres
  suppressions »), à éviter pour une nouvelle suppression. `RowActions` la reçoit
  par `confirm={{ preference: '…' }}`.
- Un retrait (sélection promo, widget) passe aussi par `confirmDelete()` avec un
  titre, un texte et un libellé propres.
- Rendue par `ConfirmDialogHost`, monté une fois dans
  [layouts/app-layout.tsx](../resources/js/layouts/app-layout.tsx). Hors de ce
  layout, on retombe sur `window.confirm`.
- Interdit : `window.confirm`, `confirm()`, `<Link method="delete" onBefore>`,
  ou une `Dialog` faite à la main pour une suppression.
- Produit : `deleteProduct(id, name)` ([components/products/delete-product.ts](../resources/js/components/products/delete-product.ts)).
- Visuel commun : `ConfirmationDialog` ([components/ui/confirmation-dialog.tsx](../resources/js/components/ui/confirmation-dialog.tsx)).
  Seuls le panier et les images manquantes l'utilisent encore directement, avec
  leurs propres clés (`removeItem`, `clearCart`, `removeMissingImageLink(s)`) et
  `persistConfirmationPreference()`.
- Exception : supprimer **son propre compte** (`components/users/delete-user.tsx`)
  demande le mot de passe, la dialog reste spécifique.

## Confirmation

Action importante qui n'est pas une suppression : `confirmAction()`, même fichier,
même hôte et même visuel que la [Suppression](#suppression), bouton principal sans poubelle.

```ts
if (await confirmAction({ title: 'Publier la promotion ?', description: '…', confirmLabel: 'Publier' })) …
```

- Titre en question, texte qui dit la conséquence, libellé = le verbe de l'action.
- Pas de case « Toujours demander une confirmation » : une action importante est
  toujours confirmée.
- Utilisée par : nouveau panier, figer / annuler un mailing, publier / retirer une
  promotion, abandon de modifications (apparence).

## Icônes

Toujours importer depuis [lib/icons.ts](../resources/js/lib/icons.ts), jamais une
icône d'action directement depuis `lucide-react`.

| Action | Nom | Lucide |
|---|---|---|
| Ajouter | `AddIcon` | CirclePlus (vert) |
| Modifier | `EditIcon` | Pencil |
| Supprimer | `DeleteIcon` | Trash2 (rouge) |
| Enregistrer | `SaveIcon` | Save |
| Annuler / réinitialiser | `CancelIcon` | RotateCcw |
| Exporter / télécharger | `ExportIcon` | Download |
| Importer / envoyer | `ImportIcon` | Upload |
| Colonnes | `ColumnsIcon` | Settings2 |
| Filtres | `FiltersIcon` | SlidersHorizontal |
| Voir | `ViewIcon` | Eye |
| Actualiser | `RefreshIcon` | RefreshCw |
| Retour | `BackIcon` | ArrowLeftCircle |
| Retirer / fermer | `RemoveIcon` | X |
| Menu | `MenuIcon` | EllipsisVertical |
| Chargement | `LoadingIcon` | Loader2 + `animate-spin` |
| Recherche | `SearchIcon` | Search |

`Plus` reste réservé à l'incrément de quantité et à la sélection (panier, rouleaux,
ciblage promo) : ce n'est pas « Ajouter un élément ».

## Filtres

- Filtres simples : sous la barre, appliqués immédiatement (pas de bouton « Filtrer »).
  Puces de statut avec compteur, `Select` à libellé au-dessus (`h-9`), puis
  « Réinitialiser les filtres » (`RemoveIcon`, bouton `ghost`) quand un filtre est actif.
  Exemples : Commandes, Promotions.
- Filtres riches : panneau du `SearchSelect` (`filters`), épinglable (Produits).

## Sticky

`StickyBar` ([components/ui/sticky-bar.tsx](../resources/js/components/ui/sticky-bar.tsx)) suit le header masquable.

- Sticky : la [Barre de liste](#barre-de-liste), l'[En-tête de page](#en-tête-de-page),
  les barres d'enregistrement des réglages, l'en-tête de colonnes de l'accordéon utilisateurs.
- Ne pas utiliser `StickyBar` directement dans une page : passer par `ListToolbar`
  ou `PageHeader`. Seule exception : la barre « Enregistrer » d'une sous-page de
  réglages (`topOffsetElement=".top-sticky, .settings-sticky"` + `ButtonsActions`).
- Non sticky : filtres et résumés sous la barre.

## Sauvegarde

Voir [save-button.md](save-button.md) : désactivé sans changement, surligné quand
une sauvegarde est à faire (`dirty`).

## Apparence et modèles

Page Réglages → Apparence ([pages/settings/appearance.tsx](../resources/js/pages/settings/appearance.tsx)),
préférences stockées sur l'appareil ou le compte (`user_meta.appearance_preferences`).

- **Modèle** : couleur d'accent claire et sombre, boutons (accent ou neutres), fonds
  (neutres ou teintés), arrondi, police. Définitions et feuille de style générée :
  [lib/appearance-templates.ts](../resources/js/lib/appearance-templates.ts).
- Modèles prédéfinis en lecture seule ; « InfoVegetal » (`brand`, défaut) ne surcharge
  rien d'`app.css`. Ajouter un modèle prédéfini = `PRESET_TEMPLATES` côté front **et**
  `AppearanceController::PRESET_TEMPLATES`.
- Modèles personnels : 12 au maximum, copiés depuis le modèle sélectionné puis ajustés.
  Le serveur n'accepte que des couleurs `#rrggbb`, des nombres et des énumérations :
  ces valeurs finissent dans une feuille de style.
- Pour colorer un élément selon le modèle : `bg-primary` / `text-primary` (boutons) ou
  `bg-brand-main` (accent de marque), jamais une couleur en dur.

## Reste à harmoniser

- Catégories : `create`, `edit` et `destroy` sont vides côté serveur
  (`CategoryProductsController`) : pas de bouton Ajouter ni Supprimer tant qu'ils ne
  sont pas implémentés.
- Produits : `ProductController::create` est vide : pas de bouton Ajouter.
- Pages hors charte volontairement : images manquantes (carte de progression sticky),
  pages publiques (accueil, offres, authentification, mentions légales).
