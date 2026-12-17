# Déploiement en production

La production se déploie **depuis le dossier `D:\clients\infovegetal.prod`** (clone git dédié), jamais depuis le dossier de développement `D:\clients\infovegetal.new`.

## Pourquoi deux dossiers

| Dossier | Rôle | Git |
|---|---|---|
| `infovegetal.new` | Développement (dev server Vite, modifications) | clone de `saibe974/infovegetal_new` |
| `infovegetal.prod` | Déploiement | clone du même repo, même branche `master`, même remote `production` (Infomaniak) |

Avantages du déploiement depuis le clone dédié :

- aucun dev server Vite ne verrouille `node_modules` (le `npm ci` passe du premier coup) ;
- on déploie toujours un état propre, jamais un dossier en cours de travail ;
- la passphrase SSH est saisie une seule fois par session dans un terminal interactif.

## Procédure automatique (recommandée)

Depuis le dossier de dev, une seule commande enchaîne tout :

```powershell
.\ops\deploy\deploy-prod.ps1            # options : -DryRun, -SkipInstall
```

1. vérifie que le dev est propre sur `master`, puis `git push origin master` ;
2. met à jour `infovegetal.prod` en fast-forward (ajoute `safe.directory` si besoin) ;
3. lance `deploy.ps1` dans `infovegetal.prod`. Seul le Vite de ce dossier est arrêté : le dev server de `infovegetal.new` continue de tourner.

SSH sans saisie interactive : `ops/deploy/ssh-askpass.cmd` fournit la passphrase à OpenSSH Windows, depuis la variable `DEPLOY_SSH_PASSPHRASE` ou depuis `~/.ssh/infomaniak.pass`, chiffré DPAPI et lisible seulement par le compte Windows courant. Si la passphrase manque ou est invalide, le script s'arrête avec le code **3** (`PASSPHRASE_REQUIRED`) : relancer avec `$env:DEPLOY_SSH_PASSPHRASE = '...'`. Une fois validée, elle est mémorisée chiffrée et les déploiements suivants ne demandent plus rien.

## Procédure manuelle

### 1. Pousser le travail depuis le dossier de dev

Dans `D:\clients\infovegetal.new` (si ce n'est pas déjà fait) :

```sh
git push origin master
```

Le dépôt de dev doit être propre (tout committé et poussé) avant de continuer.

### 2. Mettre à jour le clone de déploiement

Dans `D:\clients\infovegetal.prod` :

```sh
git fetch origin master
git merge --ff-only origin/master
```

`--ff-only` garantit qu'on ne déploie qu'un état exact de `origin/master` (pas de merge local).

### 3. Charger la clé SSH (une fois par session)

La passphrase est notée hors git, dans `_data/deploy-passphrase.txt`.

Dans un terminal PowerShell :

```powershell
ssh-add $env:USERPROFILE\.ssh\infomaniak
```

Saisir la passphrase quand demandé. Vérifier :

```powershell
ssh-add -l
```

La clé doit être listée. Le service `ssh-agent` doit être démarré (il est configuré en démarrage manuel ; le démarrer au besoin avec `Start-Service ssh-agent` dans un terminal administrateur).

### 4. Lancer le déploiement

Dans `D:\clients\infovegetal.prod` :

```powershell
.\deploy.ps1
```

Options utiles :

- `-Yes` : sans confirmation interactive ;
- `-SkipInstall` : sauter `npm ci` / `composer install` locaux ;
- `-DryRun` : simulation.

Le script enchaîne :

1. vérifications git (branche `master`, dépôt propre, fast-forward depuis `origin/master`) ;
2. `npm ci` + `composer install` locaux ;
3. génération Wayfinder (`--with-form`) ;
4. build des assets (`npm run build`), suppression de `public/hot` ;
5. `git push production master` (le serveur distant applique ensuite : pull, composer, migrate, optimize) ;
6. copie de `public/build` vers le serveur (scp).
7. vide le laravel.log sur le serveur

## Interdit en production

- `php artisan db:seed` : `RoleSeeder` (`syncPermissions`) écraserait les permissions des rôles.

## En cas d'échec

- **`npm ci` EPERM sur un fichier `.node`** : un processus node verrouille `node_modules` — ne pas déployer depuis le dossier de dev ; utiliser `infovegetal.prod`.
- **`Permission denied (publickey)` / commande qui pend** : la clé n'est pas chargée dans l'agent → étape 3.
- **Le déploiement a échoué après le `git push production`** : le code est sur le serveur mais pas les étapes Laravel/ scp. Relancer `.\deploy.ps1 -Yes -SkipInstall` : toutes les étapes sont idempotentes (`--ff-only`, `git pull`, `migrate --force`).
- **Vérifier l'état serveur** : `ssh infomaniak "cd sites/new.infovegetal.com && git log --oneline -1"`.

## Note sur la passphrase

- Ne **jamais** stocker la passphrase dans `deploy.ps1` ou tout fichier versionné (le repo est sur GitHub).
- La friction acceptable : `ssh-add` une fois par session (étape 3).
- Alternative définitive (assumée) : retirer la passphrase de la clé (`ssh-keygen -p -f $env:USERPROFILE\.ssh\infomaniak`, passphrase actuelle puis deux Entrées). Dans ce cas l'étape 3 devient inutile.
