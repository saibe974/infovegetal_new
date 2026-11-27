# Sécurité : règles en vigueur

Règles durables extraites du compte rendu du 4 novembre 2026, révisé le 17/11
([archive/SECURITY-REMEDIATION.md](archive/SECURITY-REMEDIATION.md) : détail des lots,
résultats des audits et retours arrière). Reprise des anciens fichiers publics : terminée le 17/11. Stockage des fichiers de commande :
[order-files-storage.md](order-files-storage.md).

## Fichiers privés

- Documents de commande et exports : disque privé `local` (`storage/app/private`),
  téléchargés uniquement via `OrderFileController`. Aucune URL `/storage/...` pour ces fichiers.
- La route automatique de fichiers privés du disque local est désactivée.
- Apache (`ops/laragon/`) et `public/.htaccess` refusent sous `/storage` les imports, commandes,
  documents personnels et extensions exécutables, ainsi que `.env` et `.git`.
- Les médias volontairement publics (logos, images produit) restent publics.

## Imports

- Privés, sous `imports/{owner_id}/{uuid}.{extension}`.
- Formats : CSV, TSV, XLS, XLSX ; contenu contrôlé côté serveur ; 100 Mio maximum, morceaux de 2 Mio maximum.
- Un transfert porte son propriétaire, sa longueur, son offset et son expiration (1 h) ; les morceaux
  d'un autre utilisateur et les positions incohérentes sont refusés. Une réponse finale perdue
  peut être redemandée sans créer un second fichier.
- Les endpoints d'import et de rapport vérifient le propriétaire du fichier.

## elFinder

- Seulement JPEG, PNG, GIF, WebP, 10 Mio maximum.
- Désactivés : création/édition de texte, extraction d'archive, montage réseau.

## PHP

- Projet sous PHP 8.3 (vhost local et script de déploiement) ; CI sous PHP 8.4.
- Ne pas passer à PHP 8.5 : PhpSpreadsheet 1.30.x exige PHP < 8.5.

## Tests

- Lancer les suites de tests l'une après l'autre : `Storage::fake` partage ses dossiers par défaut.

## Décision ouverte

- **Accès administrateur au PDF d'une commande** : `OrderAccessRegressionTest` attend 200,
  [OrderDocumentServiceTest.php:47](../tests/Feature/Services/OrderDocumentServiceTest.php) attend 404.
  Le contrôleur donne 200. À trancher par le métier avant de modifier le code ou l'un des tests.
