# Build and deploy Firebase Functions.
#
# Usage (repo root):
#   npm run deploy:functions:intgr
#   npm run deploy:functions:prod

param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('intgr', 'prod')]
    [string]$Environment
)

$ErrorActionPreference = 'Stop'

if (-not (Get-Command firebase -ErrorAction SilentlyContinue)) {
    Write-Host "firebase CLI is not installed or not in PATH" -ForegroundColor Red
    exit 1
}

Write-Host "Functions deploy ($Environment)" -ForegroundColor Cyan

& firebase use $Environment
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Building functions..." -ForegroundColor Yellow
& npm.cmd run build --prefix functions
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Deploying functions..." -ForegroundColor Yellow
if ($Environment -eq 'prod') {
    & firebase deploy --only functions --config firebase.prod.json
} else {
    & firebase deploy --only functions
}
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$project = if ($Environment -eq 'prod') { 'joystie-poc-prod' } else { 'joystie-poc' }
Write-Host "Functions deployed." -ForegroundColor Green
Write-Host "https://console.firebase.google.com/project/$project/functions"
