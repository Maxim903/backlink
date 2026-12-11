# Console backlinks — DataForSEO

Console de pilotage de la chaîne **niche → catégories Google → mots-clés → domaines concurrents → nettoyage → backlinks → opportunités**, basée sur l'API DataForSEO (options A uniquement).

| # | Étape | Endpoint |
|---|---|---|
| 0 | Catégories de la niche | `dataforseo_labs/categories` (référentiel), `dataforseo_labs/google/categories_for_domain/live` |
| 1 | Mots-clés | `dataforseo_labs/google/keywords_for_categories/live` |
| 2 | Domaines concurrents | `dataforseo_labs/google/serp_competitors/live` (par lots) |
| 3 | Nettoyage et pertinence netlinking | côté code + `dataforseo_labs/google/bulk_traffic_estimation/live` + `backlinks/bulk_ranks/live` |
| 4 | Backlinks | `backlinks/summary/live`, `backlinks/backlinks/live`, `backlinks/referring_domains/live` |
| 5 | Opportunités | `backlinks/domain_intersection/live` |

## Projets et marchés

Chaque **projet** a son marché (`location_code` / `language_code`, France par défaut), ses catégories, ses réglages et ses résultats. Les projets sont enregistrés dans le navigateur (IndexedDB) et chaque appel est archivé dans BigQuery avec le `run_id` du projet.

- **Changer de marché** sur un projet qui a déjà des résultats crée un nouveau projet (mêmes catégories et réglages) : l'ancien est conservé.
- **Nouveau / Dupliquer / Supprimer / Exporter / Importer** dans la barre latérale. Supprimer ne touche pas aux données archivées dans BigQuery.
- Le référentiel des catégories Google est le même pour tous les marchés : seule la sélection de catégories change d'un projet à l'autre.

## Pertinence netlinking (étape 3)

Le trafic organique **total** estimé de chaque site (`bulk_traffic_estimation`) permet d'écarter les sites géants et les trop petits :

| Profil | Règle |
|---|---|
| Trop gros | trafic total > maximum (50 000 visites/mois par défaut) |
| Trop petit | trafic total < minimum (100 par défaut) |
| Cible netlinking | dans la fourchette et part des mots-clés du site dans la niche ≥ seuil (10 % par défaut) |
| Peu spécialisé | dans la fourchette mais part de niche sous le seuil |

Score 0–100 : 50 % spécialisation, 35 % adéquation à la fourchette de trafic (nulle à 3× hors fourchette), 15 % autorité (rank). La même fourchette sert à filtrer les sites sources à l'étape 5. Détail du calcul : `lib/netlinking.ts`.

## Fonctionnement

- **Next.js (App Router)**. Le navigateur n'appelle jamais DataForSEO directement : il passe par `/api/dfs`, qui ajoute les identifiants côté serveur et n'autorise que les endpoints de la chaîne (`lib/dataforseo.ts`).
- Un appel = une tâche. Les boucles (lots de mots-clés, pagination, un appel par domaine) sont pilotées par le navigateur : chaque fonction Vercel reste courte.
- Chaque appel est **archivé dans Google Cloud** : JSON brut dans le bucket, tables aplaties dans BigQuery (voir plus bas).
- Les projets de la console sont gardés dans le navigateur (**IndexedDB**). Bouton *Exporter / Importer* pour sauvegarder ou transférer un projet (JSON). Chaque tableau s'exporte en CSV (séparateur `;`, compatible Excel FR).
- **Pilotage des coûts** : solde du compte (`appendix/user_data`), coût cumulé et journal de chaque appel.
- Toute la console (pages + API) est protégée par une **authentification Basic** (`proxy.ts`).

## Archivage Google Cloud (JSON brut + tables BigQuery)

Chaque appel DataForSEO fait par la console est archivé côté serveur :

1. **JSON brut** (requête + réponse complète) → `gs://baklink/raw/<endpoint>/dt=<jour>/<run_id>/<request_id>.json`
2. **Lignes aplaties** (NDJSON, une ligne par mot-clé, domaine, backlink…) → `gs://baklink/flat/<table>/dt=<jour>/<run_id>/<request_id>.ndjson`
3. **Chargement BigQuery** de ces lignes (job de chargement, `WRITE_APPEND`) dans le dataset `test-barometre-juridique.backlinks` (europe-west9). Les lignes sont envoyées directement à BigQuery : le chargement ne dépend pas de la région du bucket.

| Table | Étape | Grain |
|---|---|---|
| `api_calls` | toutes | un appel (endpoint, requête, coût, `raw_uri`) |
| `google_categories` | 0 | une catégorie du référentiel |
| `domain_categories` | 0 | une catégorie d'un site phare |
| `keywords` | 1 | un mot-clé |
| `competitors` | 2 | un domaine pour un lot de mots-clés |
| `domain_ranks` | 3 | un domaine |
| `domain_traffic` | 3, 5 | trafic total estimé d'un site |
| `backlink_summaries` | 4 | un domaine analysé |
| `backlinks` | 4 | un backlink |
| `referring_domains` | 4 | un domaine référent |
| `domain_intersections` | 5 | un couple (domaine référent, concurrent lié) |

Toutes les tables ont `request_id` (jointure avec `api_calls`), `run_id` (le projet de la console, affiché dans la barre latérale), `niche`, `fetched_at` (partition), et pour les tables d'éléments une colonne JSON `item` qui contient l'élément complet. Le schéma est dans `bigquery/schema.sql` (idempotent : `CREATE ... IF NOT EXISTS`).

Le journal des appels de la console indique pour chaque appel si l'archivage a réussi (survol = détail ou erreur). Un échec d'archivage ne bloque jamais la console.

### Compte de service

1. Créer un compte de service dans le projet `test-barometre-juridique`.
2. Lui donner :
   - sur le bucket `baklink` : **Storage Object Creator** (`roles/storage.objectCreator`) ;
   - sur le dataset `backlinks` : **BigQuery Data Editor** (`roles/bigquery.dataEditor`) ;
   - sur le projet : **BigQuery Job User** (`roles/bigquery.jobUser`).
3. Créer une clé JSON et coller son contenu (brut ou en base64) dans la variable `GCP_SERVICE_ACCOUNT_KEY` sur Vercel.

### Exemples de requêtes

```sql
-- Derniers backlinks connus par concurrent (dédoublonnés entre plusieurs collectes)
SELECT * EXCEPT(rn) FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY target, url_from, url_to ORDER BY fetched_at DESC) rn
  FROM `test-barometre-juridique.backlinks.backlinks`
) WHERE rn = 1;

-- Opportunités : domaines qui lient le plus de concurrents
SELECT referring_domain, MAX(targets_linked) AS concurrents, ARRAY_AGG(DISTINCT target) AS lesquels, MAX(rank) AS rank
FROM `test-barometre-juridique.backlinks.domain_intersections`
GROUP BY referring_domain ORDER BY concurrents DESC, rank DESC;

-- Dépense par projet et par endpoint
SELECT run_id, niche, endpoint, COUNT(*) AS appels, ROUND(SUM(cost), 4) AS cout_usd
FROM `test-barometre-juridique.backlinks.api_calls`
GROUP BY 1, 2, 3 ORDER BY cout_usd DESC;
```

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `DATAFORSEO_LOGIN` | Login API DataForSEO |
| `DATAFORSEO_PASSWORD` | Mot de passe API DataForSEO |
| `CONSOLE_USER` | Identifiant de la console (défaut : `admin`) |
| `CONSOLE_PASSWORD` | Mot de passe de la console. **Obligatoire en production** : sans lui, la console répond 503. |
| `GCP_SERVICE_ACCOUNT_KEY` | Clé JSON du compte de service (brute ou base64). Sans elle, l'archivage est désactivé. |
| `GCP_PROJECT_ID` | Défaut : `test-barometre-juridique` |
| `GCS_BUCKET` | Défaut : `baklink` |
| `BQ_DATASET` | Défaut : `backlinks` |
| `BQ_LOCATION` | Défaut : `europe-west9` |
| `ARCHIVE_ENABLED` | `false` pour couper l'archivage sans retirer la clé |

## Déploiement sur Vercel

1. Importer le dépôt dans Vercel (framework détecté automatiquement : Next.js).
2. Dans *Settings → Environment Variables*, ajouter les variables ci-dessus (au minimum DataForSEO, `CONSOLE_PASSWORD` et `GCP_SERVICE_ACCOUNT_KEY`).
3. Déployer. Le navigateur demandera l'identifiant et le mot de passe de la console.

`/api/dfs` déclare `maxDuration = 90` s : l'appel *live* plus quelques secondes d'archivage (la route attend la fin des jobs BigQuery, 10 s au maximum, pour afficher leur état).

## En local

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

En développement, si `CONSOLE_PASSWORD` est vide, la console est ouverte sans mot de passe.

## Points à vérifier dans la doc DataForSEO

Les limites et tarifs évoluent ; les valeurs par défaut de la console sont modifiables dans l'interface :

- **SERP Competitors** : nombre de mots-clés par appel (lots de 200 par défaut).
- **Keywords for Categories** : par défaut, une requête par catégorie (union des résultats) ; on peut décocher l'option pour envoyer jusqu'à 20 catégories dans une seule requête.
- **Domain Intersection** : jusqu'à 20 concurrents, mode `partial` (au moins un concurrent) ou `all` (tous les concurrents).
