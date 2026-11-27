# Correctifs locaux de sécurité — 4 novembre 2026

## Périmètre

Laravel 12 uniquement. Aucun push, déploiement, accès à la production ou changement de règle métier d'accès administrateur aux PDF. Le dépôt était propre au début du travail.

## Lot 1 : Apache Laragon

Configurations locales modifiées :

- `C:/laragon/etc/apache2/sites-enabled/00-default.conf` : refus de tout accès au vhost par défaut sur les ports 80 et 443, au lieu de servir `D:/clients`.
- `C:/laragon/etc/apache2/sites-enabled/infovegetal.new.test.conf` : DocumentRoot conservé sur `public/`, refus des documents/imports et scripts dans `public/storage`, refus des chemins sensibles. Les règles de répertoire utilisent le chemin de la jonction Windows `public/storage`. Le préfixe `auto.` a été retiré pour que Laragon conserve cette configuration, conformément à sa [documentation](https://laragon.org/docs/pretty-urls). Les copies de référence sont dans `ops/laragon/`.
- `public/.htaccess` : refus des imports, commandes, documents personnels et extensions exécutables sous `/storage`, ainsi que `.env` et `.git`.

Sauvegarde initiale : `%TEMP%/infovegetal-security-apache-20261104-001431/` (les deux configurations). Retour arrière : retirer le vhost manuel, restaurer les deux fichiers sauvegardés sous leurs noms originaux, puis vérifier `httpd -t` et relancer Apache avec les arguments Laragon existants. Cela rétablit aussi les anciennes expositions ; ne le faire que dans un environnement isolé.

Vérifications HEAD, sans téléchargement de secret : chemins `.env` et `composer.json` refusés sur le hostname prévu, localhost, 127.0.0.1 et un hostname inconnu ; témoin public 200 sur le bon vhost ; témoin d'import et témoin `*.php.txt` 403. Favicon du vhost `infovegetal.neo.test` : 200. Les témoins ont été supprimés.

Le vhost du projet utilise PHP 8.3.26 via FastCGI (témoin temporaire, en-tête `X-Diagnostic-PHP`), indépendamment de mod_php 8.5.11 qui reste chargé pour les autres sites. Le header générique `Server` peut donc encore annoncer PHP 8.5.11 : il ne mesure pas le runtime du projet. La CI reste sur PHP 8.4. Le script de déploiement référence PHP 8.3 ; la version réelle de production reste à confirmer. PhpSpreadsheet 1.30.x exige PHP < 8.5 : ne pas basculer ce projet vers PHP 8.5 avec ce lock.

## Lot 2 : documents et uploads

Les nouveaux documents de commande et exports associés sont sur le disque `local`, racine `storage/app/private`. Les téléchargements passent par `OrderFileController`. Le contrôleur garde la lecture des références historiques `public` pendant la reprise, mais les anciennes URL statiques sont refusées par Apache et `.htaccess`. Les contrôles d'accès métier existants restent identiques. La route automatique de fichiers privés du disque local est désactivée.

Les imports sont privés, sous `imports/{owner_id}/{uuid}.{extension}`. Formats autorisés : CSV, TSV, XLS, XLSX ; contenu contrôlé côté serveur, maximum 100 Mio, morceaux de 2 Mio maximum. Les identifiants sont validés avant toute opération disque. Un transfert porte son propriétaire, sa longueur, son offset et son expiration ; les morceaux d'un autre utilisateur sont refusés, ainsi que les positions incohérentes. Les derniers reçus expirent après une heure. Les transferts incomplets de l'ancien protocole doivent être recommencés. Les endpoints d'import et de rapport vérifient aussi le propriétaire du fichier.

elFinder autorise seulement JPEG/PNG/GIF/WebP jusqu'à 10 Mio ; les commandes de création/édition de texte, extraction d'archive et montage réseau sont désactivées. Les médias volontairement publics restent publics. L'exécution des extensions de scripts est interdite dans le stockage public, indépendamment du contrôle MIME.

### Reprise locale préparée

Effectuer une sauvegarde de la base et des fichiers avant toute application. Suspendre les générations de documents et imports pendant la reprise. Aucune reprise de données réelles n'a été lancée dans ce travail.

```powershell
php artisan security:privatize-files --run=local-security
php artisan security:privatize-files --run=local-security --apply
php artisan security:privatize-files --run=local-security --apply --rollback
```

La simulation inventorie sans afficher les noms ni les contenus. L'application crée un journal privé `storage/app/private/security-migration/{run}.json`, copie en streaming, compare SHA-256, met à jour les références `files`/les médias historiques de commandes et retire uniquement les sources publiques vérifiées. Les logos et images produit sont exclus. Les anciens dossiers `imports`, `commandes`, les sous-dossiers personnels `commandes` et les médias portant `source=cart-tcpdf` sont concernés. Les fichiers orphelins de ces dossiers sont mis à l'abri sans leur attribuer un propriétaire.

Une relance avec le même identifiant reprend le même inventaire. Utiliser un nouvel identifiant pour un nouveau lot. Une destination différente ou une référence modifiée provoque un arrêt sans écrasement. Le retour arrière vérifie les empreintes, restaure les références et conserve la copie privée ; il ne retire pas les interdictions HTTP. Ne pas restaurer le code ancien avant le retour arrière des références. Conserver les journaux privés pour la reprise.

Tests ciblés : propriétaire et autre utilisateur ; fichiers interdits et dépassement de taille ; identifiants et offsets invalides ; morceaux d'un autre propriétaire ; reprise répétée, intégrité, conflit de destination, retour arrière et préservation des images publiques. Les HEAD sur les anciens chemins statiques sont des contrôles Apache séparés des tests Laravel.

Retour arrière du code : retirer uniquement le diff de ce lot après sauvegarde, remettre les références avec la commande de rollback si une reprise a été appliquée, puis restaurer les fichiers précédents. Conserver les refus Apache tant que les données restent présentes dans le stockage public.

## Référence et contrat métier conservé

Référence initiale : 578 succès, 2 échecs, 2 723 assertions sous PHP 8.3.26, SQLite en mémoire, dans une copie sans `.env` réel.

- `CarrierZonesImportTest.php:47` attend `Zones importées.` alors que la locale de test retourne `Zones imported.`. L'échec de traduction reste visible ; aucune assertion n'est neutralisée.
- `OrderDocumentServiceTest.php:49` attend 404 pour l'administrateur sur le PDF de commande. `OrderAccessRegressionTest` exige explicitement 200 pour cet administrateur. Le contrôleur conserve ce dernier comportement. Une décision métier est nécessaire avant de changer la règle ou l'une des assertions.

## Lot 3 : dépendances

Les mises à jour Composer sont ciblées sur les packages signalés, avec `--minimal-changes`, sous PHP 8.3, sans scripts Artisan. Laravel reste en branche 12. Les mises à jour npm respectent les contraintes existantes ; shadcn, uniquement un CLI de génération non importé par l'application, passe en dépendance de développement corrigée. Aucun générateur shadcn n'est exécuté. Ni `--ignore-platform-reqs` ni `npm audit fix --force` ne sont utilisés.

Les résultats finaux des audits et tests sont consignés dans le compte rendu de fin de lot. Retour arrière des dépendances : restaurer uniquement les manifestes/locks de ce lot puis réinstaller avec `composer install --no-scripts` et `npm ci --ignore-scripts`. Cela réintroduit les avis corrigés ; conserver les protections d'accès.
