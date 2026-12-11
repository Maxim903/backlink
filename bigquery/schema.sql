-- Dataset et tables aplaties de la console backlinks.
-- Chaque table : partitionnée par jour de collecte, une ligne par élément renvoyé par l'API,
-- avec l'élément complet dans la colonne JSON `item` (aucune donnée perdue).
-- Colonnes communes : request_id (lien vers api_calls), run_id (projet de la console), niche, fetched_at.

CREATE SCHEMA IF NOT EXISTS `test-barometre-juridique.backlinks`
OPTIONS (location = 'europe-west9', description = 'Console backlinks DataForSEO : résultats aplatis (JSON brut dans gs://baklink/raw/)');

CREATE TABLE IF NOT EXISTS `test-barometre-juridique.backlinks.api_calls` (
  request_id STRING NOT NULL, run_id STRING, niche STRING, fetched_at TIMESTAMP NOT NULL,
  endpoint STRING, location_code INT64, language_code STRING,
  task JSON, cost FLOAT64, status_code INT64, status_message STRING,
  result_count INT64, items_count INT64, raw_uri STRING
)
PARTITION BY DATE(fetched_at) CLUSTER BY endpoint, run_id
OPTIONS (description = 'Un appel DataForSEO par ligne (requête, coût, fichier JSON brut)');

CREATE TABLE IF NOT EXISTS `test-barometre-juridique.backlinks.google_categories` (
  request_id STRING, run_id STRING, niche STRING, fetched_at TIMESTAMP NOT NULL,
  category_code INT64, category_name STRING, category_code_parent INT64
)
PARTITION BY DATE(fetched_at)
OPTIONS (description = 'Étape 0 : référentiel des catégories Google (dataforseo_labs/categories)');

CREATE TABLE IF NOT EXISTS `test-barometre-juridique.backlinks.domain_categories` (
  request_id STRING, run_id STRING, niche STRING, fetched_at TIMESTAMP NOT NULL,
  location_code INT64, language_code STRING, target STRING,
  category_path ARRAY<INT64>, category_code INT64, organic_count INT64, organic_etv FLOAT64,
  item JSON
)
PARTITION BY DATE(fetched_at) CLUSTER BY target
OPTIONS (description = 'Étape 0 : catégories d’un site phare (categories_for_domain)');

CREATE TABLE IF NOT EXISTS `test-barometre-juridique.backlinks.keywords` (
  request_id STRING, run_id STRING, niche STRING, fetched_at TIMESTAMP NOT NULL,
  location_code INT64, language_code STRING, category_codes ARRAY<INT64>, page_offset INT64,
  keyword STRING, search_volume INT64, cpc FLOAT64, competition FLOAT64, competition_level STRING,
  keyword_difficulty INT64, main_intent STRING,
  item JSON
)
PARTITION BY DATE(fetched_at) CLUSTER BY niche, keyword
OPTIONS (description = 'Étape 1 : mots-clés par catégorie (keywords_for_categories)');

CREATE TABLE IF NOT EXISTS `test-barometre-juridique.backlinks.competitors` (
  request_id STRING, run_id STRING, niche STRING, fetched_at TIMESTAMP NOT NULL,
  location_code INT64, language_code STRING, batch_keywords_count INT64,
  domain STRING, keywords_count INT64, avg_position FLOAT64, median_position FLOAT64,
  rating FLOAT64, etv FLOAT64, visibility FLOAT64,
  item JSON
)
PARTITION BY DATE(fetched_at) CLUSTER BY niche, domain
OPTIONS (description = 'Étape 2 : domaines positionnés, un lot de mots-clés par request_id (serp_competitors)');

CREATE TABLE IF NOT EXISTS `test-barometre-juridique.backlinks.domain_ranks` (
  request_id STRING, run_id STRING, niche STRING, fetched_at TIMESTAMP NOT NULL,
  target STRING, rank INT64,
  item JSON
)
PARTITION BY DATE(fetched_at) CLUSTER BY target
OPTIONS (description = 'Étape 3 : force des domaines (bulk_ranks)');

CREATE TABLE IF NOT EXISTS `test-barometre-juridique.backlinks.backlink_summaries` (
  request_id STRING, run_id STRING, niche STRING, fetched_at TIMESTAMP NOT NULL,
  target STRING, rank INT64, backlinks INT64, referring_domains INT64, referring_main_domains INT64,
  referring_ips INT64, referring_subnets INT64, referring_pages INT64, backlinks_spam_score INT64,
  broken_backlinks INT64, crawled_pages INT64, first_seen STRING,
  item JSON
)
PARTITION BY DATE(fetched_at) CLUSTER BY target
OPTIONS (description = 'Étape 4 : vue d’ensemble d’un domaine (backlinks/summary)');

CREATE TABLE IF NOT EXISTS `test-barometre-juridique.backlinks.backlinks` (
  request_id STRING, run_id STRING, niche STRING, fetched_at TIMESTAMP NOT NULL,
  target STRING, mode STRING,
  url_from STRING, domain_from STRING, url_to STRING, domain_to STRING, anchor STRING,
  text_pre STRING, text_post STRING, item_type STRING, dofollow BOOL,
  rank INT64, page_from_rank INT64, domain_from_rank INT64, backlink_spam_score INT64,
  first_seen STRING, last_seen STRING, is_lost BOOL, is_new BOOL, is_broken BOOL,
  item JSON
)
PARTITION BY DATE(fetched_at) CLUSTER BY target, domain_from
OPTIONS (description = 'Étape 4 : liste détaillée des backlinks (backlinks/backlinks)');

CREATE TABLE IF NOT EXISTS `test-barometre-juridique.backlinks.referring_domains` (
  request_id STRING, run_id STRING, niche STRING, fetched_at TIMESTAMP NOT NULL,
  target STRING, domain STRING, rank INT64, backlinks INT64, referring_pages INT64,
  backlinks_spam_score INT64, broken_backlinks INT64, first_seen STRING, lost_date STRING,
  item JSON
)
PARTITION BY DATE(fetched_at) CLUSTER BY target, domain
OPTIONS (description = 'Étape 4 : domaines référents (backlinks/referring_domains)');

CREATE TABLE IF NOT EXISTS `test-barometre-juridique.backlinks.domain_intersections` (
  request_id STRING, run_id STRING, niche STRING, fetched_at TIMESTAMP NOT NULL,
  targets ARRAY<STRING>, exclude_targets ARRAY<STRING>, intersection_mode STRING,
  referring_domain STRING, target_index INT64, target STRING, targets_linked INT64,
  rank INT64, backlinks INT64, backlinks_spam_score INT64, first_seen STRING,
  item JSON
)
PARTITION BY DATE(fetched_at) CLUSTER BY referring_domain
OPTIONS (description = 'Étape 5 : opportunités, une ligne par (domaine référent, concurrent lié) (domain_intersection)');

CREATE TABLE IF NOT EXISTS `test-barometre-juridique.backlinks.domain_traffic` (
  request_id STRING, run_id STRING, niche STRING, fetched_at TIMESTAMP NOT NULL,
  location_code INT64, language_code STRING, target STRING,
  organic_etv FLOAT64, organic_count INT64,
  item JSON
)
PARTITION BY DATE(fetched_at) CLUSTER BY target
OPTIONS (description = 'Étapes 3 et 5 : trafic organique total estimé des sites (bulk_traffic_estimation)');
