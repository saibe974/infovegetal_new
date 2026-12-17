# Règles du projet (`_docs/`)

Index des fichiers en vigueur. Mis à jour le 2026-12-17.

## En cas de conflit

1. La demande explicite de l'utilisateur.
2. Les guides (front, save-button, dashboard-widgets, deployment).
3. Les contrats (ORDER_WORKFLOW, order-files-storage, security, rights, BusinessRules).
4. Le code et ses tests, quand ils sont plus récents que le fichier : on corrige alors le fichier.
5. `archive/` : historique seulement, jamais une règle.

Une contradiction sur une règle métier se tranche avec l'utilisateur, pas d'office.
Toute modification qui change une règle met à jour son fichier dans le même changement.

## En vigueur

| Fichier | Sujet | Nature |
|---|---|---|
| [BusinessRules.md](BusinessRules.md) | Calcul : prix, marges, remises, TVA, transport, logistique, coupons | Contrat métier (fiches BR + précisions récentes en fin de fichier) |
| [ORDER_WORKFLOW.md](ORDER_WORKFLOW.md) | Cycle des commandes, suppression, préparation, signalements, documents, numérotation | Contrat fonctionnel |
| [order-files-storage.md](order-files-storage.md) | Fichiers de commande privés : chemins, accès, reprise | Contrat technique |
| [security.md](security.md) | Fichiers privés, imports, elFinder, version PHP, décision ouverte | Contrat technique |
| [rights.md](rights.md) | Rôles, permissions, droits sur les bases (propriétaires, facturants, vendeurs) | Contrat technique |
| [front.md](front.md) | Briques UI communes : barres, en-têtes, actions, suppression, icônes | Guide |
| [save-button.md](save-button.md) | Bouton de sauvegarde « dirty » | Guide (la liste d'écrans date du 2026-11-17) |
| [dashboard-widgets.md](dashboard-widgets.md) | Créer un widget de dashboard | Guide |
| [deployment.md](deployment.md) | Déploiement en production | Procédure |
| [selling-price.md](selling-price.md) | Prix de vente client | Note de chantier en cours (voir « À faire ») |
| [balance.md](balance.md) | Balance commerciale par rôle : constats, décisions, plan | Note de chantier (rien de codé) |

## Archive

| Fichier | Pourquoi archivé |
|---|---|
| [archive/AVANCEMENT.md](archive/AVANCEMENT.md) | Journal de la migration du moteur, arrêté au 2026-08-27. Règles reprises dans BusinessRules. |
| [archive/LegacyMigrationMatrix.md](archive/LegacyMigrationMatrix.md) | Suivi de migration, contradictoire et périmé. État d'implémentation repris dans BusinessRules. Sa méthode « une PR = 1 ou 2 BR » est abandonnée. |
| [archive/SECURITY-REMEDIATION.md](archive/SECURITY-REMEDIATION.md) | Compte rendu sécurité du 2026-11-04, révisé le 17/11 (auparavant à la racine du dépôt). Règles durables reprises dans security.md. |

## Hors de `_docs/`

| Fichier | Statut |
|---|---|
| `../docs/order-files-storage.md` | Doublon plus récent (04/11) de [order-files-storage.md](order-files-storage.md), fusionné le 2026-11-27. Ne plus le modifier. |
| `../docs/order-snapshot-architecture.md` | Principe toujours valable (une commande n'est jamais recalculée), détaillé par BR-047. Versionné. |
| `../docs/sales-engine-design-v2.md`, `-v3.md`, `feuille-de-route-metier.md` | Conception du moteur (juillet). Historique. |
| `../docs/audit-runtime-pricing-engine.md`, `diagnostic-price-vs-price-ttc-user5-db4.md` | Diagnostics datés (juillet). Historique. |

## Règles et données

Ce dossier ne contient que des règles, toutes versionnées. Les données (dumps `.sql`, `.env`, logs, fichiers fournisseurs, passphrase de déploiement) sont dans `../_data/`, hors git.

`../CLAUDE.md` (local, hors git) est lu par Claude à chaque session : il renvoie ici et dit quel fichier lire selon le sujet. Un fichier ajouté ou archivé ici met à jour cet index **et** la table de `CLAUDE.md`.
