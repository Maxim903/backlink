#!/usr/bin/env bash
# Configuration Google Cloud de la console backlinks, à exécuter dans Google Cloud Shell.
# Peut être relancé : ce qui existe déjà est conservé.

PROJECT="test-barometre-juridique"
BUCKET="baklink"
DATASET="backlinks"
LOCATION="europe-west9"
SA_NAME="backlink-console"
SA="${SA_NAME}@${PROJECT}.iam.gserviceaccount.com"
KEY_FILE="$HOME/backlink-console-key.json"
B64_FILE="$HOME/backlink-console-key.b64.txt"

step() { echo; echo "==> $*"; }
fail() { echo "ERREUR : $*" >&2; exit 1; }

step "Projet actif : $PROJECT"
gcloud config set project "$PROJECT" || fail "projet inaccessible"

step "Activation des API (Storage, BigQuery, IAM)"
gcloud services enable storage.googleapis.com bigquery.googleapis.com iam.googleapis.com || fail "activation des API"

step "Bucket gs://$BUCKET"
if loc=$(gcloud storage buckets describe "gs://$BUCKET" --format="value(location)" 2>/dev/null); then
  echo "Le bucket existe (région : $loc)."
else
  echo "Bucket introuvable dans ce projet : création en $LOCATION…"
  gcloud storage buckets create "gs://$BUCKET" --project="$PROJECT" --location="$LOCATION" --uniform-bucket-level-access \
    || fail "impossible de créer gs://$BUCKET (nom peut-être déjà pris ailleurs : changez BUCKET ici et GCS_BUCKET sur Vercel)"
fi

step "Dataset BigQuery $DATASET"
bq --project_id="$PROJECT" show --dataset "${PROJECT}:${DATASET}" >/dev/null 2>&1 \
  && echo "Le dataset existe." || fail "dataset ${PROJECT}:${DATASET} introuvable (exécutez bigquery/schema.sql)"

step "Compte de service $SA"
if gcloud iam service-accounts describe "$SA" >/dev/null 2>&1; then
  echo "Le compte de service existe."
else
  gcloud iam service-accounts create "$SA_NAME" \
    --display-name="Console backlinks (Vercel)" \
    --description="Archivage DataForSEO : bucket $BUCKET + dataset $DATASET" || fail "création du compte de service"
  sleep 10   # laisse le temps au compte d'être visible par IAM
fi

step "Droit de lecture/écriture dans le bucket (Storage Object User : archives + sauvegarde des projets)"
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" \
  --member="serviceAccount:$SA" --role="roles/storage.objectUser" >/dev/null || fail "droit sur le bucket"

step "Droit d'écriture dans le dataset (BigQuery Data Editor)"
bq query --project_id="$PROJECT" --location="$LOCATION" --use_legacy_sql=false \
  "GRANT \`roles/bigquery.dataEditor\` ON SCHEMA \`${PROJECT}.${DATASET}\` TO \"serviceAccount:${SA}\"" || fail "droit sur le dataset"

step "Droit de lancer des jobs BigQuery (BigQuery Job User)"
gcloud projects add-iam-policy-binding "$PROJECT" \
  --member="serviceAccount:$SA" --role="roles/bigquery.jobUser" --condition=None >/dev/null || fail "droit jobUser"

if [ "${RIGHTS_ONLY:-}" = "1" ]; then
  step "Droits mis à jour (RIGHTS_ONLY=1 : pas de nouvelle clé)"
  exit 0
fi

step "Clé JSON du compte de service"
gcloud iam service-accounts keys create "$KEY_FILE" --iam-account="$SA" \
  || fail "création de clé refusée (si le message cite iam.disableServiceAccountKeyCreation : voir le dépannage)"
base64 -w0 "$KEY_FILE" > "$B64_FILE"
rm -f "$KEY_FILE"

step "Terminé"
echo "Valeur de GCP_SERVICE_ACCOUNT_KEY enregistrée dans : $B64_FILE"
