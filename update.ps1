# update.ps1 — one-command update: sync this repo to GitHub and deploy to Home Assistant.
#
# Because the repo commits dist/ and every build rewrites it, a normal `git pull`
# fails with "local changes would be overwritten". This script resets to the
# remote instead (discarding the locally rebuilt dist, which the build
# regenerates anyway), so it never hits that conflict.
#
# A reset discards everything, not only dist/. So it refuses to run while there
# are uncommitted or untracked changes anywhere else, and lists them. -Force
# skips that check. Commits that were never pushed are still left behind by the
# reset either way (they stay reachable through `git reflog`).
#
# Usage:
#   .\update.ps1              # update from origin/master (default)
#   .\update.ps1 -Branch foo  # update from a specific branch
#   .\update.ps1 -Force       # also discard uncommitted work outside dist/
#   .\update.ps1 -Deployed <path>  # where rollup's autoDeploy copies the bundle,
#                                  # if your HA config is not mapped to Z:

param(
    [string]$Branch = "master",
    [string]$Deployed = "Z:\www\community\ha-device-dashboard\ha-device-dashboard.js",
    [switch]$Force
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

# Everything `git status` reports outside dist/ is work the reset below would
# destroy. Porcelain lines are "XY path" (or "XY old -> new" for a rename), and
# git always prints forward slashes; a path with odd characters comes quoted.
$status = @(git status --porcelain)
if ($LASTEXITCODE -ne 0) { Write-Host "git status failed - is this a git checkout?" -ForegroundColor Red; exit 1 }
$dirty = @($status | Where-Object { $_ } | Where-Object {
    $path = ($_.Substring(3) -split ' -> ')[-1].Trim('"')
    -not $path.StartsWith('dist/')
})
if ($dirty.Count -gt 0 -and -not $Force) {
    Write-Host "Refusing to update: there are uncommitted changes outside dist/, and this" -ForegroundColor Red
    Write-Host "script resets the working tree to origin/$Branch." -ForegroundColor Red
    $dirty | ForEach-Object { Write-Host "    $_" }
    Write-Host "Commit or stash them, or re-run with -Force to discard them (untracked files are kept)." -ForegroundColor Yellow
    exit 1
}

Write-Host "==> Syncing to origin/$Branch ..." -ForegroundColor Cyan
git fetch origin
if ($LASTEXITCODE -ne 0) { Write-Host "git fetch failed." -ForegroundColor Red; exit 1 }
git checkout -- . 2>$null            # drop working-tree changes (the rebuilt dist; more with -Force)
git checkout $Branch
if ($LASTEXITCODE -ne 0) { Write-Host "Could not check out $Branch." -ForegroundColor Red; exit 1 }
git reset --hard "origin/$Branch"    # match the remote exactly — no merge, no conflict
if ($LASTEXITCODE -ne 0) { Write-Host "Could not reset to origin/$Branch." -ForegroundColor Red; exit 1 }

Write-Host "==> Building ..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { Write-Host "Build failed." -ForegroundColor Red; exit 1 }

$dest = $Deployed
if (Test-Path $dest) {
    # Read the tag out of the console banner the bundle prints, so this keeps
    # working when BUILD_TAG changes prefix — it used to look for a literal
    # "mobile-editor-*" and silently reported nothing for every tag since. The
    # banner names the tag by a minified variable (`%c ${Xx} `, whatever the build named it; BUILD_TAG from
    # src/build-tag.ts), so follow it to the string it is set to.
    $text = Get-Content -Raw -LiteralPath $dest
    $tag = "not found"
    if ($text -match 'ha-device-dashboard %c \$\{([\w$]+)\}') {
        $var = [regex]::Escape($Matches[1])
        if ($text -match ('(?<![\w$])' + $var + '="([^"]+)"')) { $tag = $Matches[1] }
    } elseif ($text -match 'ha-device-dashboard %c ([\w.-]+)') {
        $tag = $Matches[1]
    }
    Write-Host "==> Deployed to HA." -ForegroundColor Green
    Write-Host "    build tag: $tag"
} else {
    Write-Host "WARNING: $dest not found. Is the Z: drive mapped?" -ForegroundColor Yellow
}

Write-Host "==> Done. Restart the HA app (or Ctrl+Shift+R on desktop) to load it." -ForegroundColor Yellow
