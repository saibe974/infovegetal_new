# Fichiers personnels de commandes

Les nouvelles commandes et les exports activés utilisent le disque privé `local` :

`storage/app/private/user-meta/{user_id}/commandes/{AAAA}/{MM}/{fichier}`

(Vérifié dans `OrderDocumentService` le 2026-11-27. Règles de sécurité associées : [security.md](security.md).)

Le nom affiché et téléchargé conserve le modèle configuré. Le nom physique inclut la commande, l'identité du document et une empreinte de contenu pour éviter les collisions et préserver la version précédente en cas d'échec d'enregistrement. Le mois est conservé lors des régénérations. Une contrainte unique et un verrou empêchent les doublons de références par propriétaire et document.

## Attribution et accès

- PDF : client, facturants et commerciaux concernés ; une seule copie par utilisateur même s'il cumule les rôles.
- Le client reçoit l'ensemble de sa commande. Les autres destinataires reçoivent uniquement les bases qui les concernent, avec les frais de transport et remises propres à ces bases. Un coupon global ne pouvant être réparti sans règle métier, un document partiel mentionne « Sous-total hors coupon global ».
- CSV/TSV/XLSX : facturant ; client et commercial concernés si `shared` est activé. Les données de chaque export sont limitées à sa base.
- Brouillon sauvegardé : PDF pour son propriétaire uniquement.
- Consultation dans **Paramètres → Mes fichiers**, avec filtres année/mois. Les aperçus du tableau des commandes utilisent aussi les routes privées.
- Les téléchargements directs vérifient le propriétaire connecté. Exception : la route PDF de commande conserve l'accès administrateur existant, en attente d'une décision métier (voir [security.md](security.md#décision-ouverte)). Aucun lien `/storage/commandes/...` n'est produit. L'impersonation conserve le comportement existant de l'application : le compte connecté effectif détermine les fichiers accessibles.
- Les documents sont référencés dans `files`. Aucune nouvelle copie publique n'est créée dans `user_meta_files`. Les logos et autres médias de profil ne sont pas déplacés par cette modification.

## Installation et reprise (historique)

**Terminée le 2026-11-17** : les anciens dossiers publics (`commandes`, `imports`,
`user-meta/{id}/commandes`) ont été supprimés avec leurs références orphelines, et les
commandes `orders:migrate-files` / `security:privatize-files` ont été retirées du code.
Les interdictions Apache sur ces chemins restent en place. La suite de cette section
décrit l'ancienne procédure, conservée pour mémoire.

```sh
php artisan migrate --path=database/migrations/2026_09_13_000001_add_order_document_fields_to_files.php
php artisan orders:migrate-files
php artisan orders:migrate-files --apply
php artisan orders:migrate-files --apply --retire-public
npm run build
```

La première commande de reprise est une simulation. `--apply` copie les fichiers identifiés et vérifie leur empreinte ; les sources privées vérifiées sont retirées, les sources publiques restent jusqu'à `--retire-public`. Les historiques sont conservés comme versions distinctes, sans remplacer un document récemment régénéré.

Les destinataires historiques sont établis à partir des références existantes. Un ancien PDF n'est dupliqué aux intervenants que si le snapshot confirme une seule base et ses acteurs. Les anciennes règles de partage des exports n'étant pas historisées, leurs accès ne sont pas élargis d'après la configuration actuelle.

Avec `--retire-public`, une source publique non attribuable est copiée et vérifiée dans `storage/app/private/order-file-migration/quarantine`, puis retirée du stockage public. Elle n'est attribuée à aucun utilisateur. Un code de sortie non nul signale les éléments à examiner. Les formats ou événements anciens non reconnus doivent être examinés à partir de l'inventaire.

Les correspondances et empreintes sont conservées dans `storage/app/private/order-file-migration/records`. Les suppressions portent exclusivement sur chaque fichier source vérifié, jamais sur un dossier utilisateur partagé. Pour restaurer une source après une erreur d'attribution, utiliser son journal et sa copie privée ; rétablir un fichier dans le stockage public le rendrait de nouveau accessible sans authentification.

Effectuer la reprise pendant une fenêtre sans génération de commandes et sauvegarder la base et les fichiers avant toute migration en production. La migration locale ne déploie aucune modification sur le serveur de production.
