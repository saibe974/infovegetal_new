# Bouton de sauvegarde « dirty »

Règle UI de l'application : un bouton de sauvegarde est **désactivé tant qu'il n'y a
rien à enregistrer**, et **surligné** (halo pulsant de la couleur du bouton) dès qu'une
sauvegarde est à faire. Après une sauvegarde réussie, il redevient désactivé.

## Les briques

| Brique | Fichier | Rôle |
|---|---|---|
| `SaveButton` | `resources/js/components/save-button.tsx` | `Button` + props `dirty` et `saving` |
| `ButtonsActions` prop `dirty` | `resources/js/components/buttons-actions.tsx` | bouton Save icône des barres d'actions |
| `useDirtyState(value)` | `resources/js/hooks/use-dirty-state.ts` | état local (hors `useForm`) → `{ dirty, markSaved }` |
| `unsavedHighlightClass`, `useUnsavedPulseColor` | `save-button.tsx` | surlignage seul, pour un bouton atypique |

Les barres `UserFormToolbar`, `DatabaseStickyBar` et `AppearanceToolbar` relaient
une prop `dirty` vers `ButtonsActions`.

### Sémantique de `dirty`

| valeur | bouton |
|---|---|
| `false` | désactivé |
| `true` | actif + surligné |
| `undefined` | toujours actif, sans surlignage (création, action ponctuelle) |

`saving` désactive le bouton et affiche un loader. `disabled` reste disponible pour
les autres conditions (sélection vide, import en cours…).

## Recettes

### 1. Formulaire `useForm` d'Inertia (cas le plus courant)

```tsx
const form = useForm({ ... });

const save = () =>
    form.put(url, {
        preserveScroll: true,
        onSuccess: () => form.setDefaults(), // l'état enregistré devient la référence
    });

<SaveButton type="submit" dirty={form.isDirty} saving={form.processing}>
    {t('Save')}
</SaveButton>
// ou dans une barre d'actions
<ButtonsActions save={save} saving={form.processing} dirty={form.isDirty} />
```

- **Sans `setDefaults()` après succès, le bouton reste actif** : `isDirty` compare
  à l'état initial du formulaire, pas à l'état serveur.
- Si la réponse du serveur modifie des données (ids créés…), faire
  `setDefaults({ ...donnéesEnvoyées, champ: valeurServeur })` puis `setData` (voir
  `settings/profile.tsx`).
- `transform()` n'affecte pas `isDirty` : on peut l'utiliser librement.

### 2. Composant `<Form>` d'Inertia

```tsx
<Form ...>
    {({ processing, isDirty }) => (
        <SaveButton saving={processing} dirty={isDirty}>…</SaveButton>
    )}
</Form>
```

### 3. État local (`useState`, `router.post`, `fetch`)

Comparer **ce qui est envoyé**, pas l'état d'interface (onglet actif, champ brut…) :

```tsx
const buildPayload = () => ({ ... });
const { dirty, markSaved } = useDirtyState(buildPayload());

const save = () => {
    const payload = buildPayload();
    router.post(url, payload, { onSuccess: () => markSaved(payload) });
};

<SaveButton onClick={save} dirty={dirty} saving={saving}>…</SaveButton>
```

### 4. Référence fournie par le serveur

Si les props serveur sont rechargées après la sauvegarde, comparer directement à
elles, sans hook (voir `settings/permissions.tsx`, `users/roles-permissions.tsx`,
`orders/show.tsx` → format de numérotation) :

```tsx
const dirty = pattern !== numbering.pattern;
```

Pour des listes d'ids, comparer des clés triées (`[...ids].sort().join(',')`).

## Ne pas utiliser

- Ne pas **masquer** le bouton quand il n'y a pas de changements
  (`save={hasChanges ? save : undefined}`) : l'afficher désactivé avec `dirty`.
- Pas de `dirty` sur les **actions** qui ne reflètent pas un état à enregistrer :
  sauvegarde du panier (génère un document), « Créer », « Filtrer »,
  « Rechercher », boutons de confirmation de dialogue.
- Pas de bouton du tout si l'écran **s'enregistre seul** (layout du dashboard).

## Écrans branchés (2026-11-17)

| Écran | Méthode |
|---|---|
| `settings/profile.tsx` (+ prix de vente) | `useForm` + `setDefaults` |
| `settings/appearance.tsx`, `pages/appearance.tsx` | snapshot JSON existant |
| `settings/password.tsx` | `<Form>` `isDirty` (reset après succès) |
| `settings/permissions.tsx` | référence serveur |
| `users/form.tsx` (création) | `useForm` `isDirty` |
| `users/index.tsx` (ordre de l'arbre) | `hasChanges` existant |
| `users/roles-permissions.tsx` | référence serveur |
| `users/db.tsx` | `useDirtyState` sur le payload |
| `products/db-edit.tsx`, `db-mapping.tsx`, `db-billing.tsx` | `useForm` + `setDefaults` |
| `products/form.tsx` | `useForm` + `setDefaults` |
| `products/bulk-edit.tsx` | `hasChanges` existant |
| `products/categories-index.tsx` | `hasChanges` existant |
| `carriers/form.tsx` | `useForm` + `setDefaults` |
| `orders/show.tsx` (lignes, format de numérotation) | `changed` existant / référence serveur |
| `promotions/general`, `products`, `audience`, `presentation`, `coupons` | `useForm` (déjà `setDefaults`) |
| `promotions/mailing.tsx` | `isDirty` en édition, toujours actif en création |
| Bibliothèque de modèles de fichiers (`template-library.tsx`) | comparaison au modèle chargé |

## Checklist pour un nouvel écran

1. Remplacer le `Button` de sauvegarde par `SaveButton` (ou passer `dirty` à
   `ButtonsActions` / à la barre d'outils).
2. Choisir la source de `dirty` : `form.isDirty`, `<Form>` `isDirty`,
   `useDirtyState(payload)` ou comparaison aux props serveur.
3. Remettre la référence à jour après succès (`setDefaults()` / `markSaved()`), sauf
   si la référence vient des props serveur.
4. Vérifier : chargement → désactivé ; modification → surligné ; retour à la
   valeur initiale → désactivé ; sauvegarde → désactivé.
