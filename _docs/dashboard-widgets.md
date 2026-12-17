# Créer un widget de dashboard

Un widget = un endpoint JSON + un composant autonome + une entrée de catalogue.
**Référence à copier pour un widget « liste » : le widget Utilisateurs** (type `users`) :

| Rôle | Fichier de référence |
|---|---|
| Endpoint | `app/Http/Controllers/Api/UsersWidgetController.php` |
| Route | `routes/users.php` (`api.users-widget.index`) |
| Composant | `resources/js/components/dashboard/users-widget.tsx` |
| Test | `tests/Feature/Http/UsersWidgetTest.php` |

## Recette (type `foo`, page source `pages/foo/index.tsx`)

Remplacer `foo`/`Foo` partout. Conventions de nommage, à respecter pour que tout se retrouve :

| Quoi | Nom |
|---|---|
| Type (clé du catalogue, du rôle minimum, du middleware) | `foo` — **ne plus jamais le changer** une fois en prod (layouts et presets enregistrés) |
| Contrôleur | `App\Http\Controllers\Api\FooWidgetController` |
| Route | `GET /api/foo-widget`, nom `api.foo-widget.index`, dans le fichier de routes de la page source |
| Helper front (Wayfinder) | `api.fooWidget.index.url({ query })` depuis `@/routes/api` |
| Composant | `components/dashboard/foo-widget.tsx`, exports `FooWidget` et `fooWidgetSettings` |
| Test | `tests/Feature/Http/FooWidgetTest.php` |

1. **Endpoint** : copier `UsersWidgetController`.
   - Reprendre **l'autorisation et le scope du contrôleur de la page source** (`authorize(...)` + `scope...()`), et sa recherche (`?q=`).
   - `total` = compte **avant** la limite ; limite lue avec `WidgetLimit::from($request, <défaut>)` (`app/Support`) :
     0 = tout (plafonné à 200), sinon 1 à 50.
   - Tri ou filtre paramétrables : lire la valeur dans une liste blanche (`sort === 'name' ? … : défaut`).
   - Réutiliser la Resource de la page si elle expose les `abilities` (eager-loader ce qu'elle lit).
   - Retour : `{ items, total }`, plus des champs propres si besoin (ex. `can_impersonate`).
2. **Route** : même middleware que la page source + `dashboard.widget:foo` (403 sous le rôle minimum) :
   ```php
   Route::get('/api/foo-widget', [FooWidgetController::class, 'index'])
       ->middleware(['verified', 'dashboard.widget:foo'])
       ->name('api.foo-widget.index');
   ```
   Puis `php artisan wayfinder:generate --with-form` (`--with-form` obligatoire).
3. **Rôle minimum** : si la page source n'est pas ouverte à tous, ajouter `'foo' => '<rôle>'` dans
   `DashboardAccessService::DEFAULT_MIN_ROLES` (le plus bas rôle qui peut voir la page). Sinon le widget est proposé
   à des gens dont l'endpoint renverra 403 (ils verraient « Aucun résultat »).
4. **Composant** : copier `users-widget.tsx`, garder la structure, adapter `Item`, les paramètres et le rendu des lignes.
5. **Catalogue** (`pages/dashboard.tsx`, `WIDGET_CATALOG`) :
   ```tsx
   foo: {
       label: 'Foos', // clé i18n, sert de titre par défaut
       defaults: { w: 6, h: 6, minW: 3, minH: 4 },
       settings: fooWidgetSettings,
       render: (settings) => <FooWidget settings={settings} />,
   },
   ```
6. **Traductions** : chaque nouvelle clé (`label` du catalogue, libellés des paramètres, textes) dans les **6** fichiers
   `lang/{en,fr,de,es,it,nl}.json`, à la suite des autres libellés de widgets (après `"Show the description"`).
   Vérifier d'abord si la clé existe déjà (`"Search"`, `"No results"`, `"View all"`, `"Total"`, `"Name"`, `"Email"`,
   `"Created at"`, `"Show the search field"`, `"Show the email address"`… existent).
7. **Test** : copier `UsersWidgetTest.php` : invité → 401, sans droit sur la page → 403, sous le rôle minimum → 403,
   périmètre respecté, recherche + limite (dont `limit=0` = tout).
8. **Vérifier** : `php artisan test tests/Feature/Http/FooWidgetTest.php`, `npm run types`, `npx eslint <fichiers>`.

## Briques front communes (`components/dashboard/widget-list.tsx`)

| Brique | Rôle |
|---|---|
| `useWidgetList<Item, Response>(url, searchEnabled)` | Fetch JSON, recherche debouncée (300 ms, 2 caractères min.), annulation des requêtes dépassées. Renvoie `items`, `total`, `rest` (non affichés), `data` (réponse complète), `loading`, `search`, `query` (recherche appliquée), `setSearch`, `reload`. |
| `useWidgetLimit(limit)` | Traduit le réglage `limit` en nombre à demander (`requested`) : N, ou 10 si 0 puis tout après « Afficher tout » (`expandable`, `expand`). |
| `WidgetSearchBar` | Recherche (ou libellé, `label`) + spinner + compteur. |
| `WidgetBody` | Zone scrollable (`min-h-0 flex-1 overflow-auto`), message si vide (`emptyText`), fondu en bas quand il reste des éléments (`more`). |
| `WidgetMore` | Pied, seulement s'il reste des éléments : « Afficher tout (N de plus) » (réglage à 0) ou « Voir les N autres → » vers la page source (`href`, avec la recherche en `q` si la page la gère). Sans page source (Connexions récentes), pas de lien. |

### Nombre à afficher (règle commune à tous les widgets liste)

Champ `limitField('Number of foos')` (clé `limit`, 0 à 50, aide « 0 = tout ») :

- **0** : les 10 premiers, puis « Afficher tout » charge le reste **dans le widget** ;
- **N** : N éléments ; s'il en reste, « Voir les N autres » ouvre la page correspondante ;
- tout est visible : **pas de pied**.

`url` doit être stable : `useCallback((q) => api.fooWidget.index.url({ query: q ? { q, limit: requested } : { limit: requested } }), [requested])`.
Toute valeur de paramètre qui change les données (limite, tri, filtre) va dans la query et dans les dépendances.

Squelette :

```tsx
const { requested, expandable, expand } = useWidgetLimit(settingNumber(settings, 'limit', 8));
const url = useCallback((q: string) => api.fooWidget.index.url({ query: { limit: requested, ...(q ? { q } : {}) } }), [requested]);
const { items, total, rest, loading, search, query, setSearch } = useWidgetList<FooItem>(url, showSearch);

return (
    <div className="flex h-full min-h-0 flex-col">
        <WidgetSearchBar showSearch={showSearch} search={search} onSearch={setSearch} loading={loading} total={total} />
        <WidgetBody empty={items.length === 0} loading={loading} more={rest > 0}>
            {view === 'table' ? renderTable() : renderList()}
        </WidgetBody>
        <WidgetMore rest={rest} expandable={expandable} onExpand={expand} href={fooRoutes.index.url({ query: query ? { q: query } : {} })} />
    </div>
);
```

Tous les widgets liste suivent ce modèle, Commandes compris (`carts-widget.tsx` : endpoint `api.carts-widget.index`,
rendu par `CartsList` en mode `embedded`). Le dashboard ne charge plus de données pour les widgets.

## Règles

**Un widget est un composant autonome qui fetch ses propres données.** Il ne doit jamais :

- utiliser `usePage()` (données de page Inertia) : ce dont il a besoin (droits, état de session) vient de son endpoint ;
- rendre `<Head>` ;
- déclencher de reload/visit Inertia global (navigation OK via `<Link>`) ;
- dépendre de `withAppLayout` ou de props de page.

Si la page source contient déjà l'affichage voulu, **extraire** le sous-composant réutilisable plutôt que de paramétrer
la page, dans `components/<domaine>/` (ex. `DbProductActions`, `RoleBadges` dans `components/users/role-badges.tsx`,
`TaxgoInput` / `CarrierBases` / `formatDays` dans `components/carriers/carrier-parts.tsx`), et faire utiliser
ces morceaux par la page aussi : un seul rendu à maintenir.

Rendu :

- lignes compactes : `px-2 py-1.5`, `text-sm` / `text-xs` ;
- actions par ligne avec `RowActions` (`_docs/front.md`), au survol (`group/item` + `hidden group-hover/item:block`,
  ou `invisible group-hover/item:visible` dans un tableau), affichées seulement selon les `abilities` ;
- pas de suppression depuis un widget si le `destroy` de la page redirige ailleurs (la visite Inertia quitterait le dashboard) ;
- vues : `list` par défaut, `table` / `cards` si elles ont du sens (`VIEW_OPTIONS`).

## Paramètres du widget

Chaque widget exporte un schéma `WidgetSettingsSchema` (`components/dashboard/widget-settings.ts`). La fenêtre
« Paramètres du widget » affiche toujours le **nom**, puis les champs du schéma (et le rôle minimum pour un dev).

```tsx
export const fooWidgetSettings: WidgetSettingsSchema = {
    fields: [
        viewField([VIEW_OPTIONS.list, VIEW_OPTIONS.table]), // clé `view`, défaut = 1re option
        limitField('Number of foos'), // clé `limit`, 0 = tout
        { key: 'sort', label: 'Sort', type: 'select', options: [{ value: 'recent', label: 'Most recent' }, { value: 'name', label: 'Name' }] },
        { key: 'showSearch', label: 'Show the search field', type: 'boolean' },
        { key: 'showDescription', label: 'Show the description', type: 'boolean', visibleWhen: (s) => s.view === 'cards' },
    ],
    defaults: { view: 'list', limit: 8, sort: 'recent', showSearch: true, showDescription: true },
};
// Dans le composant : settingString / settingNumber / settingBool(settings, key, défaut).
```

- types de champ : `select` (options), `number` (`min`/`max`), `boolean` ; libellés = clés i18n ;
- défauts **complets** : le widget reçoit les valeurs complétées par les défauts ; seules celles qui en diffèrent sont
  enregistrées (propriété `settings` du widget dans `users_meta.dashboard_layout`) ;
- côté serveur, `settings` n'accepte que des scalaires (chaîne ≤ 255, nombre, booléen), clés `[A-Za-z][A-Za-z0-9_]*`, 30 au plus ;
- un paramètre envoyé à l'endpoint y est **borné à nouveau** (ne pas faire confiance au front).

## Tailles par défaut

`defaults` est un `LayoutItem` react-grid-layout (12 colonnes, rangées de 60 px). Toujours définir `minW`/`minH`.

| Widget | Taille |
|---|---|
| Liste simple | `w: 4, h: 5, minW: 3, minH: 4` |
| Liste avec tableau | `w: 6, h: 6, minW: 3, minH: 4` |
| Tableau pleine largeur | `w: 12, h: 6` |
| Indicateur | `w: 3, h: 2` |

## Renommer un widget

Changer seulement le `label` du catalogue (et ses traductions), **jamais le type**. Mettre l'ancien libellé dans
`aliases` : les titres enregistrés avec l'ancien libellé (layouts, presets) restent traités comme « non renommés » et
prennent la nouvelle traduction. Ex. : type `carts`, `label: 'Orders'`, `aliases: ['Carts']`.

## Fonctionnement de la grille (pour info)

| Pièce | Fichier | Rôle |
|---|---|---|
| Grille générique | `components/dashboard/widget-grid.tsx` | react-grid-layout 2.x (comme l'appli comptes) : la grille gère seule le geste en cours, l'état et la sauvegarde ne changent qu'à la fin (`onDragStop` / `onResizeStop`), le contenu des widgets n'est pas re-rendu pendant le geste ; poignées droite, bas et coin ; widgets empilés sous 640 px. Drag/resize, en-tête (paramètres à gauche, suppression à droite), fenêtre de paramètres, ajout via catalogue. **Ne pas modifier** pour ajouter un widget. |
| Page dashboard | `pages/dashboard.tsx` | Catalogue + fabrique de contenu. |
| Persistance | `Settings/DashboardLayoutController.php`, `lib/dashboard-preferences.ts` | Layout par utilisateur dans `users_meta` (clé `dashboard_layout`), sauvegarde debouncée. |

**Un seul widget par type** sur un dashboard : « Ajouter un widget » ne propose pas les types déjà présents.

### Rôle minimum

Service : `app/Services/DashboardAccessService.php`.

- Ordre : `guest < client < supplier < commercial < admin < dev`. Le rôle d'un utilisateur est le plus haut de ses rôles
  propres ; pendant une impersonation, ceux du compte impersonné.
- Un dev règle le rôle minimum d'un type dans la fenêtre de paramètres (table `dashboard_widget_roles`, `null` = tout
  le monde). À défaut : `DashboardAccessService::DEFAULT_MIN_ROLES` (`recent-logins`, `users` → `commercial` ; `carriers` → `admin`).
- Un widget au-dessus du rôle est masqué, absent du menu d'ajout et retiré du layout enregistré à la sauvegarde
  suivante (le serveur filtre aussi). Le middleware `dashboard.widget:<type>` complète l'autorisation de l'endpoint,
  il ne la remplace pas.

### Agencements prédéfinis (par rôle)

- Agencements **nommés**, plusieurs par rôle (nom unique dans un rôle), table `dashboard_presets`. Le **plus ancien**
  d'un rôle est son agencement par défaut.
- Menu « Agencements » des **dev** : enregistrer son agencement (nom + rôle), et pour chacun : appliquer, remplacer,
  renommer (nom et rôle), supprimer. Les widgets au-dessus du rôle visé sont écartés. Un titre non renommé est
  enregistré comme clé i18n (libellé du catalogue).
- Menu des **autres rôles** : agencements de leur rôle et des rôles inférieurs (le défaut marqué « Par défaut ») ; un
  clic remplace leur dashboard, après confirmation. Masqué s'il n'y en a aucun.
- Sans layout enregistré : agencement par défaut de son rôle, sinon du premier rôle inférieur qui en a un, sinon
  `DEFAULT_CONFIG` de `pages/dashboard.tsx` (un widget `carts`, titre « Orders »). Tant que l'utilisateur ne touche à
  rien, il suit les changements de cet agencement.
- Le layout et les réglages d'accès sont des props de la page dashboard (`dashboardLayout`, `dashboardAccess`).
