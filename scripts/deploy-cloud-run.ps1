# Build and deploy both Python Cloud Run services.
# Does not set GOOGLE_API_KEY. The key already on the service stays.
#
# Usage (repo root):
#   npm run deploy:cloud-run:intgr
#   npm run deploy:cloud-run:prod

param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('intgr', 'prod')]
    [string]$Environment
)

$ErrorActionPreference = 'Stop'

if (-not (Get-Command gcloud -ErrorAction SilentlyContinue)) {
    Write-Host "gcloud CLI is not installed or not in PATH" -ForegroundColor Red
    exit 1
}

$project = if ($Environment -eq 'prod') { 'joystie-poc-prod' } else { 'joystie-poc' }
$region = 'us-central1'
$registry = "$region-docker.pkg.dev/$project/cloud-run-source-deploy"

$services = @(
    @{
        Name = 'process-screenshot'
        Config = 'services/graph-telemetry/cloudbuild.yaml'
        RunArgs = @('--memory', '1Gi')
    },
    @{
        Name = 'generate-selfie'
        Config = 'services/selfie/cloudbuild.yaml'
        RunArgs = @('--memory', '2Gi', '--cpu', '2', '--timeout', '540')
    }
)

Write-Host "Cloud Run deploy ($Environment) project $project" -ForegroundColor Cyan
Write-Host "GOOGLE_API_KEY is left as already configured on each service."
Write-Host ""

foreach ($svc in $services) {
    $image = "$registry/$($svc.Name)"
    Write-Host "Building $($svc.Name)..." -ForegroundColor Yellow
    & gcloud builds submit `
        --config $svc.Config `
        --substitutions "_IMAGE_NAME=$image" `
        --project $project `
        .
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "Deploying $($svc.Name)..." -ForegroundColor Yellow
    & gcloud run deploy $svc.Name `
        --image $image `
        --platform managed `
        --region $region `
        --allow-unauthenticated `
        --project $project `
        @($svc.RunArgs)
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    $url = & gcloud run services describe $svc.Name `
        --region $region `
        --project $project `
        --format="value(status.url)"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "$($svc.Name) $url" -ForegroundColor Green
    Write-Host "  health: $url/health"
    Write-Host ""
}

Write-Host "Done. Redeploy Firebase functions only if a URL above changed." -ForegroundColor Cyan
if ($Environment -eq 'prod') {
    Write-Host "  npm run deploy:functions:prod"
} else {
    Write-Host "  npm run deploy:functions:intgr"
}
Write-Host "Secrets: CLOUD_RUN_SERVICE_URL (process-screenshot), CLOUD_RUN_SELFIE_SERVICE_URL (generate-selfie)."
