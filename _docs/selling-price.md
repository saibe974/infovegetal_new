# Prix de vente client (`selling_price`)

Mémo de suivi du développement — démarré le 2026-11-17.

## Objectif

Un client achète des produits sur la plateforme et peut les revendre avec ses
propres tarifs. Il définit pour cela un ou plusieurs **profils de prix de vente**,
sur le même modèle que les profils facturant / commercial.

## Règle d'un profil

Volontairement plus simple que les conditions facturant / commercial
(inspirée de `Cart.updatePrixClient` dans l'ancien `clients/infovegetal`,
`plugins/commande/js/cart.js`, sans `-`, `/` ni l'arrondi « 50c ») :

| champ | valeurs | sens |
|---|---|---|
| `base` | `excluding_transport` \| `including_transport` | prix d'achat hors transport ou transport inclus, que l'achat soit au prix départ ou rendu (anciennes valeurs `departure` / `selling` relues comme hors / inclus) |
| `operator` | `multiply` \| `add` | × ou + |
| `value` | décimal | saisie libre, virgule ou point (ex. `1,35`) |
| `unit` | `amount` \| `percent` | nb ou % |
| `rounding` | `unit` \| `tenth` \| `hundredth` | unité, dixième, centième |
| `direction` | `up` \| `down` | supérieur ou inférieur |

Calcul (`computeSellingPrice` dans `resources/js/lib/selling-price.ts`) :

- `+ nb` : base + valeur — `+ %` : base + base × valeur / 100
- `× nb` : base × valeur — `× %` : base × valeur / 100
- puis arrondi `ceil` / `floor` au pas choisi.

Différence avec l'ancien projet : là-bas le % était toujours calculé sur le prix
de vente même quand la base était le prix rendu ; ici il porte sur la base choisie.

Valeurs par défaut d'un nouveau profil : hors transport × 1 (nb), centième supérieur.

## État actuel

- **Affichage seul** : le prix client est affiché dans le checkout (option), il
  n'entre dans aucun total, commande ni document.
- **Transporteurs** : hors périmètre, rien n'en dépend.
- Affiché pour tous les utilisateurs éditables (pas de filtre sur le rôle `client`).

## Stockage

Table `users_meta`, une seule ligne par utilisateur :

| colonne | valeur |
|---|---|
| `key` | `selling_price` (`UserMeta::SELLING_PRICE_KEY`) |
| `type` | `json` |
| `title` | `Prix de vente` |
| `value` | `{ "profiles": [{ "id", "name", "conditions": règle }], "default_profile_id" }` |

- `selling_price` fait partie de `UserMeta::SYSTEM_KEYS` : il est ignoré par la
  synchro des informations complémentaires (`UserMetaSyncService::sync`), exclu de
  leur liste et refusé comme clé de meta dynamique par les FormRequests.
- Aucun profil → la ligne est supprimée.

## Code

| Rôle | Fichier |
|---|---|
| Carte UI (liste des profils + nom + règle) | `resources/js/components/users/user-selling-price-card.tsx` |
| Types, normalisation, calcul (`computeSellingPrice`) | `resources/js/lib/selling-price.ts` |
| Formulaire de règle | `resources/js/components/users/selling-price-rule-form.tsx` |
| Checkout | `resources/js/pages/products/cart.tsx` (prop `cart_selling_price` envoyée par `CartController::checkout`) |
| Liste de profils réutilisée | `components/sales/SellerProfilesPanel.tsx` (props `title`, `emptyLabel`, `children` ; « + » aligné sur le titre) |
| Intégration form | `resources/js/pages/settings/profile.tsx` — champ `selling_price` du form global, envoyé en JSON string |
| Persistance | `App\Services\UserMetaSyncService::syncSellingPrice()` |
| Appels | `Settings\ProfileController::update`, `UserManagementController::update` |
| Validation | `selling_price` : `sometimes|nullable|json` (ProfileUpdateRequest, UserUpdateRequest) |
| Test | `tests/Feature/Settings/ProfileUpdateTest.php` — « selling price profiles… » |

## UI

- Carte « Prix de vente » en fin de colonne 1 de l'édition utilisateur.
- Ordre sous `xl` (colonnes en `display: contents` + `order-*`) :
  logo → infos → infos complémentaires → prix de vente.
- Création (« + » à droite du titre) / suppression / renommage de profils,
  une règle par profil avec un exemple calculé sur 10 €.
- Enregistré avec le bouton Enregistrer global du profil.

## Checkout (panier)

- Si le client a au moins un profil, chaque bloc fournisseur affiche une case
  « Afficher le prix client » dans son en-tête, alignée à droite (état local, non mémorisé).
- Case cochée : profil par défaut ; sélecteur de profil si plusieurs profils.
- Le prix client s'affiche en gris sous le prix unitaire et sous le total de
  chaque ligne (`ClientPriceHint`), desktop et mobile.
- Bases calculées par groupe fournisseur (`getPurchaseBasesPerUnit`,
  `components/cart/cart-pricing.ts`), quel que soit le mode d'achat :
  - **hors transport** : prix unitaire sans la part transport (retirée en mode
    rendu via `getCartPricing(..., { renderedDeliveryPerRoll: 0 })`) ;
  - **transport inclus** : prix unitaire payé (qui contient déjà le transport
    en mode rendu) + part du transport facturé du groupe, répartie au prorata de la place sur les rolls (quantité / taille
    d'un roll), ou de la valeur hors transport si une taille de roll manque.
  - Les remises du panier ne sont pas déduites.
- **Deux lignes** (prix rendu) : si le profil calcule « transport inclus », que le
  produit est acheté au prix rendu et qu'un transport est facturé en plus
  (rolls incomplets, minimum, suppléments) : en gris le prix client calculé si
  ce transport était nul (base = prix rendu payé), puis le vrai prix client,
  coloré selon son écart avec le prix calculé : vert ≤ 5 %, orange > 5 %,
  rouge > 20 %. Un « i » bleu à côté du vrai prix ouvre une infobulle :
  prix souhaité, prix réel, écart en % et explication (transport facturé en
  plus du prix rendu : roll incomplet, minimum de transport, suppléments).
  Une seule ligne grise quand les deux sont identiques.
- Total ligne client = prix unitaire client arrondi × quantité.

## À faire

- [x] Afficher le prix client dans le checkout (option par fournisseur).
- [ ] Mémoriser l'option / le profil choisi (actuellement perdu au rechargement).
- [ ] Prix client dans le catalogue, les documents (bon de commande, PDF…) ?
- [ ] Restreindre éventuellement l'affichage au rôle `client`.
