# Copies the Apexora coding agents into .claude\agents so Claude Code picks them up.
# Run once from this folder:  powershell -ExecutionPolicy Bypass -File .\install-agents.ps1
$src = Join-Path $PSScriptRoot "agents"
$dst = Join-Path $PSScriptRoot ".claude\agents"
New-Item -ItemType Directory -Force -Path $dst | Out-Null
Copy-Item (Join-Path $src "*.md") $dst -Force
Write-Host "Installed agents into $dst"
Get-ChildItem $dst -Filter *.md | ForEach-Object { Write-Host " - $($_.Name)" }
