# OpenAthlete ESIE : images et mise à jour de l'instance

Ce dépôt est un fork d'[OpenAthlete](https://github.com/openathleteorg/openathlete). Il ajoute :

- le système de zones ESIE (I1 à I7, calculées sur la PMA et la FC max) ;
- la validation des séances sans enregistrement (« Fait » ou « Pas fait », avec le RPE) ;
- l'objectif de l'athlète en texte libre ;
- le recalcul automatique des zones ESIE quand la PMA change ;
- les notifications Garmin en Push, en plus du Ping (voir plus bas).

Le travail se fait sur la branche `esie`. La branche `main` reste une copie d'`upstream/main`.

## Images Docker

Pousser un tag `esie-vX.Y.Z` lance `.github/workflows/esie-images.yml`. Ce workflow publie deux images (amd64) :

- `ghcr.io/geoffreygit38/openathlete-esie-api:X.Y.Z`
- `ghcr.io/geoffreygit38/openathlete-esie-web:X.Y.Z`

Chaque image reçoit aussi le tag `latest`.

```bash
git tag esie-v1.0.0
git push origin esie-v1.0.0      # jamais `git push --tags`, ni de tag vX.Y.Z amont
```

À faire une seule fois sur GitHub :

- autoriser les workflows du fork (onglet **Actions**) ;
- après le premier build, rendre publics les deux paquets : **Packages** > le paquet > **Package settings** > **Change visibility**.

## Mettre à jour l'instance (Portainer) sans perdre de données

L'API applique elle-même les migrations de la base à chaque démarrage. Les données sont dans le volume Docker `<stack>_postgres_data` : changer d'image n'y touche pas. Il ne faut **jamais** supprimer le stack, lancer `docker compose down -v` ni `docker volume prune`.

### 1. Sauvegarder (à chaque mise à jour)

```bash
docker inspect openathlete-api --format '{{.Config.Image}}'     # noter l'image actuelle
docker exec openathlete-postgres pg_dump -U openathlete -Fc openathlete > ~/openathlete-$(date +%F).dump
docker exec -i openathlete-postgres pg_restore -l < ~/openathlete-$(date +%F).dump | head   # le dump se relit
```

Copiez le dump hors du VPS, par exemple avec `scp` vers votre PC. Si votre offre le permet, prenez aussi un snapshot du VPS dans le panneau IONOS.

### 2. Répéter sur une copie (recommandé)

Cette étape vérifie que la nouvelle image migre bien une copie de votre base, sans toucher à l'instance. Remplacez `AAAA-MM-JJ` par la date du dump et `X.Y.Z` par la version à installer.

```bash
docker run -d --rm --name oa-rehearsal -e POSTGRES_USER=openathlete -e POSTGRES_PASSWORD=x -e POSTGRES_DB=openathlete pgvector/pgvector:pg16
until docker exec oa-rehearsal pg_isready -U openathlete; do sleep 1; done; sleep 3
docker exec -i oa-rehearsal pg_restore -U openathlete -d openathlete --no-owner < ~/openathlete-AAAA-MM-JJ.dump
docker run --rm --network container:oa-rehearsal \
  -e DATABASE_URL=postgresql://openathlete:x@localhost:5432/openathlete \
  ghcr.io/geoffreygit38/openathlete-esie-api:X.Y.Z \
  sh -c 'cd /app/libs/database && prisma migrate deploy'
docker rm -f oa-rehearsal
```

La sortie attendue est « All migrations have been successfully applied ».

### 3. Basculer

Dans Portainer, ouvrez le stack existant et choisissez **Editor**. Ne changez que les deux lignes d'image :

```yaml
x-api-image: &api-image ghcr.io/geoffreygit38/openathlete-esie-api:${ESIE_VERSION:-1.0.0}
# ...
  web:
    image: ghcr.io/geoffreygit38/openathlete-esie-web:${ESIE_VERSION:-1.0.0}
```

Cliquez ensuite sur **Update the stack**, avec **Re-pull image** activé. Il n'y a aucune nouvelle variable d'environnement à ajouter. Pour les versions suivantes, il suffit de changer `ESIE_VERSION`.

### 4. Contrôler

```bash
docker logs openathlete-api 2>&1 | grep -iE "migrat|error" | tail -20
docker exec openathlete-postgres psql -U openathlete -c \
  "select migration_name, finished_at from _prisma_migrations order by started_at desc limit 8"
```

Dans l'application, vérifiez que :

- les comptes, les séances et les activités existants sont là ;
- ESIE se choisit dans **Réglages > Zones** ;
- une séance passée affiche **✔ Fait / ✘ Pas fait**.

### Revenir en arrière

- **Retour à l'image précédente** : remettez les lignes d'image notées à l'étape 1, puis cliquez sur **Update the stack**. Les colonnes ajoutées par ESIE sont ignorées par l'ancien code.
- **Restauration des données** : arrêtez `openathlete-api` et `openathlete-web`, puis restaurez le dump avec la commande ci-dessous. Remettez ensuite l'image précédente.

  ```bash
  docker exec -i openathlete-postgres pg_restore -U openathlete -d openathlete --clean --if-exists < ~/openathlete-AAAA-MM-JJ.dump
  ```

Gardez le dump plusieurs jours après la mise à jour.

## Récupérer les mises à jour d'OpenAthlete

```bash
git fetch upstream
git checkout main && git merge --ff-only upstream/main && git push origin main
git checkout esie && git merge main        # résoudre les conflits éventuels
scripts/verify.sh
git push origin esie
git tag esie-v1.1.0 && git push origin esie-v1.1.0
```

Sur le VPS, refaites ensuite les étapes 1 à 4 avec `ESIE_VERSION=1.1.0`.

Les changements ESIE sont faits pour limiter les conflits :

- les migrations ajoutent sans rien supprimer ;
- le code ESIE est dans des fichiers à part (`apps/api/src/modules/esie`, `libs/shared/src/utils/zone-systems`, `zone-models.esie.ts`…) ;
- seules de courtes modifications touchent les fichiers d'OpenAthlete, marquées `ESIE fork` (`git grep "ESIE fork"` les liste).

Si un conflit touche une de ces lignes, gardez les deux versions : celle d'OpenAthlete, puis l'appel ESIE. Les tests du dossier `apps/api/src/modules/esie` échouent si une fusion fait disparaître un appel ESIE, et `scripts/verify.sh` les lance.

## Garmin : Ping, Push ou les deux

Le portail développeur Garmin fixe, pour chaque type de données, comment Garmin les envoie :

- en **Ping**, le serveur va chercher les données avec le jeton de l'utilisateur ;
- en **Push**, les données arrivent directement dans la requête.

OpenAthlete n'accepte que le Ping. Le fork accepte aussi le Push, selon la variable `GARMIN_NOTIFICATION_MODE` :

| Valeur | Ping | Push |
| --- | --- | --- |
| `both` (défaut, variable absente) | enregistré | enregistré |
| `ping` (comportement d'OpenAthlete) | enregistré | ignoré |
| `push` | récupéré, pas enregistré | enregistré |

En Push, le serveur croit le contenu de la requête. Seul le secret de l'URL du webhook (`GARMIN_WEBHOOK_SECRET`) prouve qu'elle vient de Garmin : ne le montrez pas dans des captures, et régénérez-le (`openssl rand -hex 32`, puis le portail Garmin) s'il a fuité.

Le code est dans `apps/api/src/modules/esie/garmin-notification-mode.ts`. Le fichier d'OpenAthlete `garmin.provider.service.ts` ne contient qu'un appel, dans `processNotification`.

Après un déploiement, une activité manquée se récupère avec **Summary Resender** dans le portail Garmin.
