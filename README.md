# Console backlinks — DataForSEO

Console de pilotage de la chaîne **niche → catégories Google → mots-clés → domaines concurrents → nettoyage → backlinks → opportunités**, basée sur l'API DataForSEO (options A uniquement).

| # | Étape | Endpoint |
|---|---|---|
| 0 | Catégories de la niche | `dataforseo_labs/categories` (référentiel), `dataforseo_labs/google/categories_for_domain/live` |
| 1 | Mots-clés | `dataforseo_labs/google/keywords_for_categories/live` |
| 2 | Domaines concurrents | `dataforseo_labs/google/serp_competitors/live` (par lots) |
| 3 | Nettoyage et pertinence netlinking | côté code + `dataforseo_labs/google/bulk_traffic_estimation/live` + `backlinks/bulk_ranks/live` |
| 4 | Backlinks | `backlinks/summary/live`, `backlinks/backlinks/live`, `backlinks/referring_domains/live` |
| 5 | Couples cible ← source (intermédiation) | `backlinks/domain_intersection/live` (méthode A) ou calcul local (méthode B) |
| 6 | Contacts des prospects (WHOIS + pages du site, import CRM) | `domain_analytics/whois/overview/live`, `on_page/content_parsing/live` |


> Le dossier `vitrine/` contient le site public (Sillage), indépendant de la console : voir `vitrine/README.md`.

## Projets et marchés

Chaque **projet** a son marché (`location_code` / `language_code`, France par défaut), ses catégories, ses réglages et ses résultats. Les projets sont enregistrés dans le navigateur (IndexedDB) et chaque appel est archivé dans BigQuery avec le `run_id` du projet.

- **Changer de marché** sur un projet qui a déjà des résultats crée un nouveau projet (mêmes catégories et réglages) : l'ancien est conservé.
- **Nouveau / Dupliquer / Supprimer / Exporter / Importer** dans la barre latérale. Supprimer ne touche pas aux données archivées dans BigQuery.
- Le référentiel des catégories Google est le même pour tous les marchés : seule la sélection de catégories change d'un projet à l'autre.

## Couples d'intermédiation (étape 5)

Pour chaque **domaine cible**, on cherche les **domaines sources** qui font des liens vers d'autres sites de la niche (ses **pairs**) mais pas encore vers lui. Chaque résultat est un couple *cible ← source*.

- **Cibles** : les domaines sélectionnés à l'étape 3 (cliquables pour en retirer), plus une liste libre de domaines clients hors sélection.
- **Pairs d'une cible** : les autres domaines sélectionnés à l'étape 3, dans leur ordre (20 au plus pour la méthode A).
- **Méthode A (DataForSEO)** : 1 appel `domain_intersection` par cible (`targets` = pairs, `exclude_targets` = cible, mode `partial`, 1 000 sources au plus). Les sources qui font déjà un lien vers la cible sont exclues par l'API.
- **Méthode B (locale, gratuite)** : à partir des domaines référents et backlinks récupérés à l'étape 4. Couverture limitée à ce qui a été récupéré ; si la cible n'a pas de données à l'étape 4, les liens existants ne peuvent pas être exclus (couples marqués ⚠).
- Tableau : cible, source, nombre de pairs liés et lesquels, rank, liens vers les pairs, spam score, trafic de la source (bouton *Estimer le trafic des sources*) et taille par rapport à la fourchette de l'étape 3. Filtres par cible, pairs liés minimum, spam maximum, fourchette de trafic ; export CSV.
- **Trois vues** (sans appel supplémentaire, filtres appliqués) :
  - *Couples* : une ligne par couple cible ← source ;
  - *Sources* (vendeurs à recruter) : une ligne par source, avec le nombre de cibles pour lesquelles elle est une opportunité, les sites de la niche qu'elle lie, rank, spam, trafic, et le **format probable** de ses liens (article sponsorisé, lien dans un article, annuaire, sitewide, forum), la part de liens dofollow et un exemple de page. Le format est déduit des backlinks récupérés à l'étape 4 (adresse de la page, ancre, texte autour : `lib/linkFormat.ts`) ; c'est une heuristique à confirmer en ouvrant l'exemple ;
  - *Cibles* (acheteurs à démarcher) : une ligne par cible, avec le nombre de couples, les couples forts (source liée à 3 pairs ou plus), les meilleures sources, et ses domaines référents comparés à la moyenne de ses pairs (résumé de l'étape 4).
- Recalculer une cible remplace ses couples. Les couples font partie du projet (sauvegarde cloud) et sont retrouvés par *Reconstituer* depuis BigQuery (méthode A).

## Contacts des prospects (étape 6)

Pour les sources et cibles des couples (et des domaines ajoutés à la main) :

- **WHOIS** (`domain_analytics/whois/overview/live`, lots de 100 domaines) : date de création (âge), expiration, registrar, trafic estimé, domaines référents. Alertes : domaine expiré, expirant sous 45 jours, créé il y a moins d'un an. Le WHOIS de DataForSEO **ne contient pas les coordonnées du titulaire** (masquées depuis le RGPD) et beaucoup de .fr en sont absents.
- **Pages du site** : accueil, puis jusqu'à 3 pages trouvées dans ses liens (publicité / partenariats pour une source, contact, mentions légales, à propos). Trois modes :
  - *Gratuite, puis DataForSEO en secours* (par défaut) : le serveur de la console lit la page lui-même (`/api/page`, gratuit). Si le site bloque (anti-robots, 403/429, panne), la page est lue par `on_page/content_parsing/live` (≈ 0,0002 $), et les autres pages du site aussi. Si aucun email n'est trouvé, l'accueil est relu par DataForSEO avec JavaScript (site construit en JavaScript), plus cher.
  - *Gratuite seulement* ou *DataForSEO seulement*.

  On en tire emails (y compris « [at] » et données structurées JSON-LD), téléphones, société, SIREN, directeur de la publication, réseaux sociaux. L'email retenu est classé selon le rôle (publicite@ d'abord pour une source, contact@ pour une cible ; noreply, dpo, rgpd… écartés).
  La lecture gratuite refuse les adresses internes (protection SSRF), suit 5 redirections au plus, lit 2 Mo et 12 s au maximum par page.
- **Import CRM** : automatique après la lecture (option), ou par sélection. Les champs déjà renseignés à la main (email, téléphone, contact) ne sont jamais écrasés ; les autres emails trouvés restent cliquables dans la fiche.

Détail : `lib/enrich.ts`, `lib/fetchPage.ts`, `components/Step6Contacts.tsx`.

## CRM (activité commerciale)

Entrée **CRM** de la barre latérale : pilotage de la prospection des **sources** (sites qui publient, vendeurs) et des **cibles** (clients, acheteurs). **Chaque projet a son propre CRM** : prospects, historique, tarifs, commandes et tableau de bord ne concernent que le projet ouvert ; seuls les réglages (expéditeur, signature, modèle d'IA) et les modèles d'emails sont communs.

- **Alimentation** : à l'étape Couples, vues *Sources* et *Cibles*, cocher des lignes puis *Ajouter la sélection au CRM* (ou *Tout ajouter*). Un domaine déjà présent est mis à jour (cibles / sources liées, rank, spam, trafic, format), jamais dupliqué. Ajout manuel possible.
- **Pipeline** : À contacter → Contacté → Relancé → En négociation → Gagné / Perdu, et *Ne plus contacter* (envoi bloqué).
- **Fiche prospect** : contact, email, téléphone, page contact, notes, prochaine action ; **email** à partir d'un modèle (variables `{{domaine}}`, `{{contact}}`, `{{niche}}`, `{{liés}}`, `{{signature}}`), envoyé depuis la console ; **noter une action** (réponse reçue, appel, note) ; **tarifs** de la source (article sponsorisé, insertion, annuaire…) ; commandes liées ; historique complet.
- Après un email : le prospect passe *Contacté* (puis *Relancé*), une relance est planifiée (5 jours par défaut). Une réponse notée le fait passer *En négociation*.
- **À faire** : relances en retard et du jour, premiers contacts, commandes à suivre (publication, facturation, encaissement).
- **Commandes** : cible ← source, format, prix d'achat (prérempli avec le tarif de la source), prix de vente, marge, ancre, URL à lier, URL publiée, statut (Devis → Commandé → En rédaction → Publié → Facturé → Payé, ou Annulé).
- **Tableau de bord** : relances, emails envoyés, taux de réponse, prospects par étape, chiffre d'affaires et marge réalisés (statuts Publié, Facturé, Payé), par mois.
- **Sauvegarde** : `gs://baklink/crm/projects/<run_id>.json.gz` (CRM du projet) et `gs://baklink/crm/shared.json.gz` (réglages et modèles), versionnés par le bucket et copiés dans le navigateur. Une modification faite dans un autre onglet n'est jamais écrasée sans confirmation. L'ancien CRM unique (`crm/crm.json.gz`, conservé) est réparti automatiquement au premier chargement : chaque prospect va dans le projet de collecte d'où il vient, ceux ajoutés à la main dans le projet ouvert à ce moment-là.
- Les **réponses** des prospects arrivent dans votre messagerie (adresse `MAIL_FROM` ou `MAIL_REPLY_TO`) : les noter dans la fiche avec *Noter une action*.

### Envoi des emails (SMTP)

Variables à ajouter sur Vercel :

| Variable | Exemple |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` · `smtp-relay.brevo.com` · `ssl0.ovh.net` |
| `SMTP_PORT` | `587` (STARTTLS) ou `465` (SSL) |
| `SMTP_USER` | identifiant SMTP |
| `SMTP_PASSWORD` | mot de passe SMTP (Gmail : *mot de passe d'application*, compte avec validation en deux étapes) |
| `MAIL_FROM` | `Prénom Nom <contact@votredomaine.fr>` |
| `MAIL_REPLY_TO` | facultatif : adresse de réponse |

Sans ces variables, la console reste utilisable : *Copier* le message, l'envoyer depuis votre messagerie, puis *Noter comme envoyé*.

Chaque email porte la mention de désinscription (réglable) et un en-tête `List-Unsubscribe`. Prospection B2B : n'écrire qu'à des adresses professionnelles, en rapport avec l'activité du site, et passer en *Ne plus contacter* toute personne qui le demande.

## Commandes du site et paiement (Stripe)

Le formulaire de commande de la vitrine (`/order`) envoie chaque demande à la console. Il n'y a pas de paiement à la commande : le client paie **après votre devis**, par un lien Stripe.

1. **Demande** : le client remplit le formulaire. La demande est enregistrée dans `crm/inbox.json.gz` (commun à tous les projets) et apparaît dans **CRM → Demandes du site**. Vous recevez une alerte par email, et le client un accusé de réception en anglais (si le SMTP est configuré).
2. **Devis** : vous préparez la sélection de sites, puis vous indiquez le montant total en dollars et cliquez sur **Créer le lien de paiement Stripe**. La console crée un lien de paiement Stripe (avec facture automatique) puis prépare l'email au client avec la sélection et le lien. Vous l'envoyez depuis la console ou en le copiant.
3. **Paiement** : le client paie sur la page Stripe, puis il est redirigé vers `/payment-complete` sur la vitrine. Le webhook Stripe passe la demande à **Payée** et désactive le lien. Vous recevez aussi une alerte par email.
4. **Suivi** : vous passez ensuite le statut à « En cours » puis « Publiée ».

Si vous changez le prix, recréez le lien : l'ancien est désactivé.

**Mise en place (une seule fois)**

1. Créez un compte sur stripe.com et activez-le : identité, compte bancaire, et le nom qui apparaîtra sur les relevés.
2. Dans le tableau de bord Stripe, ouvrez *Développeurs → Clés API* et copiez la **clé secrète** (`sk_live_…`). Pour un essai sans argent réel, prenez la clé de test (`sk_test_…`).
3. Ouvrez *Développeurs → Webhooks → Ajouter un endpoint*, avec l'URL `https://<votre-console>.vercel.app/api/stripe/webhook`. Choisissez les événements `checkout.session.completed` et `checkout.session.async_payment_succeeded`, puis copiez le **secret de signature** (`whsec_…`).
4. Dans Vercel, **projet console**, ajoutez :
   - `STRIPE_SECRET_KEY` ;
   - `STRIPE_WEBHOOK_SECRET` ;
   - `INBOX_SECRET` : une longue chaîne aléatoire d'au moins 16 caractères, par exemple le résultat de `openssl rand -hex 32` ;
   - `SITE_URL` : l'adresse de la vitrine, par exemple `https://www.votre-domaine.com` ;
   - `ORDER_NOTIFY_TO` (facultatif) : l'adresse qui reçoit les alertes.
5. Dans Vercel, **projet vitrine**, ajoutez :
   - `CONSOLE_URL` : l'adresse de la console, par exemple `https://<votre-console>.vercel.app` ;
   - `INBOX_SECRET` : la **même** valeur que dans le projet console.
6. Redéployez les deux projets. La console vous signale dans l'onglet *Demandes du site* ce qui manque encore.

**Sécurité**

- Seules deux routes de la console sont accessibles sans le mot de passe console :
  - `POST /api/inbox`, qui exige le secret `INBOX_SECRET` connu du seul serveur de la vitrine ;
  - `POST /api/stripe/webhook`, qui exige une signature Stripe valide de moins de 5 minutes.
- Les numéros de carte ne passent jamais par vos sites : le paiement se fait entièrement sur la page Stripe.
- Le formulaire écarte les robots simples : un champ caché que seuls les robots remplissent, et un temps minimum avant l'envoi.

## Agent IA : arguments commerciaux et rédaction des emails

Dans la fiche d'un prospect (CRM → Prospects), l'agent IA (API Google Gemini ou DeepSeek, au choix) :
- **Analyser le prospect** : argumentaire construit sur ses données (profil, angle, 3 à 5 arguments avec leur preuve chiffrée,
  accroches, objections probables, offre recommandée, score de 0 à 100, données manquantes). Gardé sur la fiche et réutilisé
  par les emails.
- **Rédiger** un premier contact, une relance (nouvel angle à chaque fois) ou une réponse au prospect, avec **3 objets** à tester.
  Le skill est choisi d'après l'historique (réponse reçue → réponse, déjà écrit → relance).

**Un seul agent, un skill par tâche** (plutôt qu'un système multi-agents) : chaque appel = règles communes
(`ai/skills/_commun.md`) + le fichier du skill (`analyse.md`, `premier-contact.md`, `relance.md`, `reponse.md`) + le
**dossier de données** du prospect préparé par la console (métriques du site, concurrents, mots-clés de la niche, couples,
domaines référents face aux concurrents, format des liens, historique des échanges, tarifs et commandes), avec une réponse
au format JSON imposé. Les skills sont de simples fichiers Markdown : modifiez-les pour changer le style ou la méthode.

Modèle et effort de réflexion : CRM → Modèles et réglages (Gemini 3.1 Pro par défaut, Gemini 3 Flash, Gemini 2.5 Flash, DeepSeek V4 Pro, DeepSeek V4 Flash ; « lister les modèles disponibles » interroge l'API avec votre clé, et un identifiant plus récent peut être saisi à la main). Chaque
email envoyé garde son origine (skill, modèle, approche de l'objet) : le tableau de bord affiche le **taux de réponse** par
origine, par modèle et par approche. Le taux d'ouverture n'est pas mesuré (pixel espion : consentement CNIL, délivrabilité).

Configuration (une clé suffit, les deux permettent de comparer) :
- `GEMINI_API_KEY` : clé créée sur aistudio.google.com (Get API key), sur un projet avec facturation activée (en version gratuite,
  Google peut utiliser les contenus pour améliorer ses produits) ;
- `DEEPSEEK_API_KEY` : clé créée sur platform.deepseek.com, compte crédité. Les données sont traitées en Chine (transfert hors UE).

Puis redéployer.

## Sauvegarde et historique

Rien de ce qui a été lancé n'est perdu, même si le cache du navigateur est vidé ou si la console est ouverte ailleurs :

- **Sauvegarde automatique** : chaque projet est envoyé dans `gs://baklink/projects/<run_id>.json.gz` (état complet compressé, résumé dans les métadonnées de l'objet) 5 secondes après chaque modification, et au changement de projet. Au chargement de la console, les projets du navigateur absents du bucket ou plus récents que leur copie y sont envoyés. Une copie du bucket plus récente (modifiée depuis un autre navigateur) n'est jamais écrasée.
- **Sélecteur de projet** (barre latérale) : projets de ce navigateur, puis ceux qui ne sont que dans le cloud (*à télécharger*). Ouvrir un projet charge toutes ses données, collecte et CRM ; si le bucket en a une version plus récente (modifiée ailleurs), c'est elle qui est ouverte. Le changement de projet est bloqué pendant un traitement en cours, pour que ses résultats ne tombent pas dans un autre projet.
- **Exporter / Importer** : le fichier JSON contient le projet et son CRM.
- **Vue *Historique*** (barre latérale) : tous les projets connus, qu'ils soient dans ce navigateur, dans le bucket ou seulement dans BigQuery (`api_calls`, un `run_id` par projet), avec marché, dates, étapes lancées, volumes, nombre d'appels et coût. Export CSV.
  - **Ouvrir** : projet présent dans ce navigateur.
  - **Restaurer** : récupère la sauvegarde du bucket (autre navigateur, cache vidé, projet supprimé localement).
  - **Reconstituer** : pour un ancien run jamais sauvegardé, recrée le projet à partir des tables BigQuery (dernier lancement de chaque étape : catégories, mots-clés, domaines avec rank et trafic, backlinks, opportunités, journal). Les réglages non archivés (exclusions, seuils, mots-clés retirés à la main) reprennent leurs valeurs par défaut.
- *Supprimer* un projet ne l'efface que de ce navigateur : sa sauvegarde et ses données BigQuery restent, il reste restaurable depuis l'historique.

API : `GET /api/projects` (liste), `GET /api/projects?id=…[&source=bigquery]`, `PUT /api/projects?id=…` (JSON gzip).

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
- Les projets de la console sont gardés dans le navigateur (**IndexedDB**) **et sauvegardés automatiquement dans le bucket** (voir *Sauvegarde et historique*). Bouton *Exporter / Importer* pour transférer un projet à la main (JSON). Chaque tableau s'exporte en CSV (séparateur `;`, compatible Excel FR).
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
   - sur le bucket `baklink` : **Storage Object User** (`roles/storage.objectUser`) : écrire les archives, et lire / lister / remplacer les sauvegardes de projets ;
   - sur le dataset `backlinks` : **BigQuery Data Editor** (`roles/bigquery.dataEditor`) ;
   - sur le projet : **BigQuery Job User** (`roles/bigquery.jobUser`).
3. Créer une clé JSON et coller son contenu (brut ou en base64) dans la variable `GCP_SERVICE_ACCOUNT_KEY` sur Vercel.

**Compte déjà configuré avec l'ancien rôle (Storage Object Creator)** : la sauvegarde des projets a besoin de lire et remplacer des objets. Dans Cloud Shell, relancer le script sans recréer de clé :

```bash
RIGHTS_ONLY=1 bash scripts/setup-gcp.sh
```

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
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `MAIL_REPLY_TO` | Envoi des emails du CRM (voir *CRM*) |
| `INBOX_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SITE_URL`, `ORDER_NOTIFY_TO` | Commandes de la vitrine et paiement Stripe (voir *Commandes du site et paiement*) |
| `GEMINI_API_KEY`, `DEEPSEEK_API_KEY` | Agent IA du CRM : arguments commerciaux et rédaction des emails (voir *Agent IA*) |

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
