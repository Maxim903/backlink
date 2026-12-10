# Configuration Google Cloud de la console backlinks.
# À exécuter dans Google Cloud Shell, en PowerShell (taper `pwsh` pour y passer).
# Le script peut être relancé : il saute ce qui existe déjà.

$ErrorActionPreference = "Stop"
$PROJECT  = "test-barometre-juridique"
$BUCKET   = "baklink"
$DATASET  = "backlinks"
$LOCATION = "europe-west9"
$SA_NAME  = "backlink-console"
$SA       = "$SA_NAME@$PROJECT.iam.gserviceaccount.com"
$KEY_FILE = "$HOME/backlink-console-key.json"

function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
function Run { & $args[0] $args[1..($args.Length - 1)]; if ($LASTEXITCODE -ne 0) { throw "Échec : $($args -join ' ')" } }

Step "Projet actif : $PROJECT"
Run gcloud config set project $PROJECT

Step "Activation des API (Storage, BigQuery, IAM)"
Run gcloud services enable storage.googleapis.com bigquery.googleapis.com iam.googleapis.com

Step "Bucket gs://$BUCKET"
$bucketLocation = gcloud storage buckets describe "gs://$BUCKET" --format="value(location)" 2>$null
if ($LASTEXITCODE -eq 0) {
  Write-Host "Le bucket existe (région : $bucketLocation)."
} else {
  Write-Host "Bucket introuvable dans ce projet : création en $LOCATION…"
  gcloud storage buckets create "gs://$BUCKET" --project=$PROJECT --location=$LOCATION --uniform-bucket-level-access
  if ($LASTEXITCODE -ne 0) {
    throw "Impossible de créer gs://$BUCKET (le nom est peut-être déjà pris par un autre projet). Choisissez un autre nom, modifiez `$BUCKET en haut du script et la variable GCS_BUCKET sur Vercel."
  }
}

Step "Dataset BigQuery $DATASET"
bq --project_id=$PROJECT show --dataset "${PROJECT}:${DATASET}" *> $null
if ($LASTEXITCODE -eq 0) { Write-Host "Le dataset existe." } else { throw "Dataset ${PROJECT}:${DATASET} introuvable : exécutez d'abord bigquery/schema.sql." }

Step "Compte de service $SA"
gcloud iam service-accounts describe $SA *> $null
if ($LASTEXITCODE -eq 0) {
  Write-Host "Le compte de service existe."
} else {
  Run gcloud iam service-accounts create $SA_NAME --display-name="Console backlinks (Vercel)" --description="Archivage DataForSEO : bucket $BUCKET + dataset $DATASET"
  Start-Sleep -Seconds 10   # laisse le temps au compte d'être visible par IAM
}

Step "Droit d'écriture dans le bucket (Storage Object Creator)"
Run gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member="serviceAccount:$SA" --role="roles/storage.objectCreator"

Step "Droit d'écriture dans le dataset (BigQuery Data Editor)"
$sql = 'GRANT `roles/bigquery.dataEditor` ON SCHEMA `' + $PROJECT + '.' + $DATASET + '` TO "serviceAccount:' + $SA + '"'
Run bq query --project_id=$PROJECT --location=$LOCATION --use_legacy_sql=false $sql

Step "Droit de lancer des jobs BigQuery (BigQuery Job User)"
Run gcloud projects add-iam-policy-binding $PROJECT --member="serviceAccount:$SA" --role="roles/bigquery.jobUser" --condition=None

Step "Clé JSON du compte de service"
gcloud iam service-accounts keys create $KEY_FILE --iam-account=$SA
if ($LASTEXITCODE -ne 0) {
  throw "Création de clé refusée. Si le message cite 'iam.disableServiceAccountKeyCreation', une règle d'organisation l'interdit : voir les instructions de dépannage."
}

$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($KEY_FILE))
Set-Content -Path "$HOME/backlink-console-key.b64.txt" -Value $b64 -NoNewline
Remove-Item $KEY_FILE

Step "Terminé"
Write-Host "Valeur de GCP_SERVICE_ACCOUNT_KEY enregistrée dans : $HOME/backlink-console-key.b64.txt"
Write-Host "Téléchargez-la avec :  cloudshell download $HOME/backlink-console-key.b64.txt"
Write-Host "Puis collez son contenu dans Vercel et supprimez le fichier :  Remove-Item $HOME/backlink-console-key.b64.txt"
