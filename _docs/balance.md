# Balance commerciale

Note de chantier, ouverte le 2026-12-17. Rien n'est codé ; ce fichier dit ce qu'il
faut décider puis faire pour remplacer la maquette du dashboard par une vraie balance,
juste pour chaque rôle et limitée à ses clients.

## Objectif

Le widget « Balance commerciale » montre, pour une période choisie, le chiffre d'affaires, les
coûts, la marge et la rentabilité **de celui qui le regarde** :

| Rôle | Voit |
|---|---|
| Client | ses achats (montants, évolution) |
| Commercial | CA et **sa** marge sur ses clients, par client et par base |
| Facturant | CA facturé et **son** gain, par client, par commercial et par base |
| Fournisseur | volumes et CA de ses bases |
| Admin / dev | tout, ventilé par commercial, facturant, base et client |

Ce tableau est une proposition : à valider (voir « Décisions »).

## État actuel

| Élément | État |
|---|---|
| Widget [commercial-balance.tsx](../resources/js/components/dashboard/commercial-balance.tsx) | Maquette : chiffres en dur, badge « Données de démonstration », boutons de période inactifs, aucun endpoint, aucun rôle minimum dans `DashboardAccessService::DEFAULT_MIN_ROLES` |
| Instantané de commande ([OrderSnapshotService](../app/Services/OrderSnapshotService.php)) | `order_headers` / `order_lines`, figés à la transmission : prix d'achat, prix de vente, part transport, marge brute, TVA par ligne. Bonne fondation. |
| [OrderKpiService](../app/Services/OrderKpiService.php) | Totaux du mois, top clients / commerciaux / bases. **Appelé nulle part**, sans périmètre par rôle. |
| Suivi de préparation (`carts.workflow`, [OrderWorkflowService](../app/Services/OrderWorkflowService.php)) | Facturant et commercial **par ligne**, quantités préparées, participants |
| Documents (`order_documents`) | Factures et avoirs par facturant (`issuer_id`) ; montants dans le JSON `snapshot`, pas en colonnes |

## Constats bloquants

### 1. Une commande à plusieurs bases est attribuée à un seul couple facturant / commercial

[OrderActorResolver](../app/Domain/Sales/Services/OrderActorResolver.php) retient la base qui pèse le plus
dans le panier et met son facturant et son commercial sur l'**en-tête**. Il n'y a qu'un en-tête par
panier (`CartController`, `existingSnapshot`) et `order_lines` n'a ni `billing_user_id` ni `seller_user_id`.
Les conditions commerciales (`conditions_snapshot`) et le gain facturant de chaque ligne sont eux aussi
calculés avec les acteurs de cette base principale.

Exemple : 600 € de la base A (commercial Paul) et 400 € de la base B (commerciale Marie) → 1 000 € et toute
la marge pour Paul, 0 pour Marie.

Le suivi de préparation, lui, résout les acteurs par ligne : l'information existe, mais pas dans l'instantané.

### 2. La marge n'est pas répartie entre les intervenants

- `order_lines.margin_amount` = (prix de vente − prix d'achat) × quantité : marge brute totale.
- Gain facturant : seulement dans `order_lines.meta.billing_gain_ht` et `order_headers.meta.billing_gain_total_ht` (JSON).
- Part du commercial : **jamais enregistrée** (seulement estimée pour les coupons, `estimateActorMargins`).
- Remises et coupons (`discount_total_ht`) : sur l'en-tête seulement, non répartis sur les lignes. La marge des
  lignes les ignore donc et est surestimée.

### 3. Commandé, pas facturé

[ORDER_WORKFLOW.md](ORDER_WORKFLOW.md) : « les indicateurs commerciaux existants continuent à lire les
instantanés de commande initiaux ». L'instantané ne voit ni les quantités préparées (lignes à zéro, produits
ajoutés), ni les signalements validés, ni les avoirs, ni les factures.

## Constats secondaires

- **Deux notions de « mes clients »** : la liste des commandes filtre par l'arbre des utilisateurs
  (`UserManagementAuthorizationService::scopeManageableOrders` : descendance ou participant) ; les conditions
  commerciales désignent un commercial par base (`seller_user_id`, `db_product_user.attributes.com`,
  `ClientSalesCondition`). Les deux peuvent diverger.
- **Statut des en-têtes figé** : `order_headers.status` vaut toujours `completed`. Il ne suit pas le cycle
  (`processing` → `closed`) ; une commande supprimée disparaît avec son en-tête.
- **Historique** (à vérifier) : aucune reprise des anciennes commandes (`processed`) vers `order_headers` n'a été
  trouvée. Si c'est le cas, la balance commence fin juin 2026 et la comparaison avec la période précédente
  sera vide au début.
- **Prix d'achat** (à vérifier) : `purchase_price` = `product->price` au moment de la commande. Confirmer que c'est
  bien le coût du facturant, et s'il comprend le transport ou non.

## Décisions à prendre (avec l'utilisateur)

- [ ] **Source du CA** : commandé (instantané), livré (quantités expédiées du workflow) ou facturé moins avoirs
      (`order_documents`) ? Possible : commandé pour la tendance, facturé pour la vérité comptable, avec deux libellés distincts.
- [ ] **Date de rattachement** : date de commande, de livraison ou d'émission de la facture.
- [ ] **« Mes clients »** pour un commercial : arbre des utilisateurs, commercial affecté sur la base, ou les deux.
- [ ] **Ce que voit chaque rôle** : valider le tableau de l'objectif. Un commercial voit-il la marge du facturant ?
      Un fournisseur voit-il une marge ?
- [ ] **Définition des coûts** affichés (prix d'achat seul, transport inclus, remises incluses).
- [ ] **Rentabilité** : marge / CA (taux de marque) ou marge / coût (taux de marge). `margin_percent` actuel = sur le
      prix d'achat (taux de marge). L'objectif « 30 % » de la maquette est-il un réglage par utilisateur ?
- [ ] **Commandes multi-bases déjà enregistrées** : les reprendre depuis `carts.workflow` ou accepter leur attribution actuelle.
- [ ] **Historique ancien** : le reprendre ou non.

## Plan

Ordre imposé : les données avant l'affichage.

### Étape 1 : acteurs par ligne (constat 1)

- [ ] Ajouter à `order_lines` : `billing_user_id`, `seller_user_id` (le `db_product_id` est déjà là).
- [ ] Dans `OrderSnapshotService::createFromPayload`, résoudre les acteurs et les conditions **par base** (la même
      résolution que le workflow), et non plus une fois pour le panier.
- [ ] Décider du sens de l'en-tête : garder la base principale pour l'affichage, mais ne plus jamais
      agréger par commercial ou facturant à partir de l'en-tête.
- [ ] Reprise des lignes existantes depuis `carts.workflow.lines` (commande artisan rejouable, journal des écarts).
- [ ] Mettre à jour [BusinessRules.md](BusinessRules.md) (BR-011 à BR-013 citées par `OrderActorResolver`) et
      [ORDER_WORKFLOW.md](ORDER_WORKFLOW.md).

### Étape 2 : partage de la marge (constat 2)

- [ ] Colonnes par ligne : `billing_gain_ht`, `seller_gain_ht` (et la remise répartie `discount_ht`), sortis du JSON.
- [ ] Répartir remises et coupons sur les lignes (au prorata, base par base pour les remises par base), comme le
      workflow le fait déjà.
- [ ] Règle écrite dans BusinessRules : marge brute = gain facturant + gain commercial (+ reste ?), arrondis compris.
- [ ] Reprise des lignes existantes (gain facturant depuis `meta`, gain commercial recalculé ou laissé vide et signalé).

### Étape 3 : source « facturé » (constat 3), selon la décision prise

- [ ] Si le facturé fait foi : extraire de `order_documents.snapshot` des lignes en colonnes (table dédiée ou colonnes
      de totaux : HT, TVA, TTC, facturant, client, date, type facture/avoir), écrites à l'émission.
- [ ] Les avoirs viennent en négatif, rattachés à la période de leur émission.
- [ ] Sinon, documenter clairement que la balance affiche le **commandé**.

### Étape 4 : statut et périmètre

- [ ] Statut lisible pour filtrer : lire `carts.status` par jointure plutôt que `order_headers.status`, ou le
      synchroniser. Exclure les paniers `current`.
- [ ] Un seul service de périmètre pour la balance, selon la décision « mes clients » et le rôle : client = ses
      commandes ; commercial = lignes où il est commercial (± ses clients de l'arbre) ; facturant = ses lignes ;
      fournisseur = ses bases (`db_product_owner`) ; admin, dev, permission `.all` = tout.
- [ ] Permission dédiée au catalogue ([rights.md](rights.md)), par ex. `balance.view.own` / `.branch` / `.all`,
      vérifiée par l'endpoint.

### Étape 5 : service et endpoint

- [ ] Remplacer ou réécrire `OrderKpiService` en un service de balance qui prend l'utilisateur et la période et
      renvoie : CA HT, coûts, marge (la sienne), rentabilité, variation vs période précédente, série
      mensuelle, ventilation (par client, par base, par commercial selon le rôle).
- [ ] Agrégats en SQL sur les colonnes (pas de lecture des JSON ligne à ligne).
- [ ] Index utiles : `order_lines (seller_user_id)`, `(billing_user_id)`, en-têtes `(order_date, client_user_id)`.
- [ ] Endpoint `GET /api/commercial-balance-widget` suivant [dashboard-widgets.md](dashboard-widgets.md)
      (middleware `dashboard.widget:commercial-balance`, le type `commercial-balance` ne change pas).
- [ ] Rôle minimum dans `DashboardAccessService::DEFAULT_MIN_ROLES` si le client n'y a pas accès.

### Étape 6 : widget

- [ ] Brancher [commercial-balance.tsx](../resources/js/components/dashboard/commercial-balance.tsx) sur l'endpoint ;
      retirer le badge « Données de démonstration ».
- [ ] Périodes fonctionnelles (30 jours, 3 mois, 6 mois, éventuellement année / personnalisée) en réglage du widget.
- [ ] Libellés et indicateurs adaptés au rôle (un client ne voit pas « marge »).
- [ ] Graphique et répartition calculés ; état vide (« pas encore de commande sur la période »).
- [ ] Réglage éventuel : ventilation affichée (clients, bases, commerciaux).
- [ ] Traductions dans les 6 fichiers `lang/*.json`.
- [ ] Option : page détaillée « Balance » avec tableau par client et export CSV, liée par « Voir plus ».

## Tests à prévoir

- Panier sur deux bases avec deux commerciaux différents : chacun ne voit que ses lignes et sa marge.
- Remise et coupon : la somme des marges des lignes égale la marge de la commande moins la remise.
- Gain facturant + gain commercial = marge brute (arrondis compris).
- Périmètre : client, commercial, facturant, fournisseur, admin ; utilisateur d'une autre branche → rien.
- Avoir émis après facture : le CA facturé baisse sur la période de l'avoir (si étape 3 retenue).
- Commande supprimée ou panier `current` : absente de la balance.
- Endpoint : invité → 401, sans droit → 403, sous le rôle minimum → 403.
