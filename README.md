# Console backlinks — DataForSEO

Console de pilotage de la chaîne **niche → catégories Google → mots-clés → domaines concurrents → nettoyage → backlinks → opportunités**, basée sur l'API DataForSEO (options A uniquement).

| # | Étape | Endpoint |
|---|---|---|
| 0 | Catégories de la niche | `dataforseo_labs/categories` (référentiel), `dataforseo_labs/google/categories_for_domain/live` |
| 1 | Mots-clés | `dataforseo_labs/google/keywords_for_categories/live` |
| 2 | Domaines concurrents | `dataforseo_labs/google/serp_competitors/live` (par lots) |
| 3 | Nettoyage | côté code + `backlinks/bulk_ranks/live` (optionnel) |
| 4 | Backlinks | `backlinks/summary/live`, `backlinks/backlinks/live`, `backlinks/referring_domains/live` |
| 5 | Opportunités | `backlinks/domain_intersection/live` |

Marché par défaut : France (`location_code` 2250, `language_code` "fr"), modifiable dans la barre latérale.

## Fonctionnement

- **Next.js (App Router)**. Le navigateur n'appelle jamais DataForSEO directement : il passe par `/api/dfs`, qui ajoute les identifiants côté serveur et n'autorise que les endpoints de la chaîne (`lib/dataforseo.ts`).
- Un appel = une tâche. Les boucles (lots de mots-clés, pagination, un appel par domaine) sont pilotées par le navigateur : chaque fonction Vercel reste courte.
- Les données du projet sont stockées dans le **localStorage** du navigateur. Bouton *Exporter / Importer* pour sauvegarder ou transférer un projet (JSON). Chaque tableau s'exporte en CSV (séparateur `;`, compatible Excel FR).
- **Pilotage des coûts** : solde du compte (`appendix/user_data`), coût cumulé et journal de chaque appel.
- Toute la console (pages + API) est protégée par une **authentification Basic** (`proxy.ts`).

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `DATAFORSEO_LOGIN` | Login API DataForSEO |
| `DATAFORSEO_PASSWORD` | Mot de passe API DataForSEO |
| `CONSOLE_USER` | Identifiant de la console (défaut : `admin`) |
| `CONSOLE_PASSWORD` | Mot de passe de la console. **Obligatoire en production** : sans lui, la console répond 503. |

## Déploiement sur Vercel

1. Importer le dépôt dans Vercel (framework détecté automatiquement : Next.js).
2. Dans *Settings → Environment Variables*, ajouter les 4 variables ci-dessus.
3. Déployer. Le navigateur demandera l'identifiant et le mot de passe de la console.

`/api/dfs` déclare `maxDuration = 60` s, suffisant pour les endpoints *live*.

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
