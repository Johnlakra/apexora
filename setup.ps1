# Apexora Holidays - one-time setup on Windows (PowerShell).
# Run from this folder:   powershell -ExecutionPolicy Bypass -File .\setup.ps1
$ErrorActionPreference = "Stop"
function Need($cmd, $hint) { if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { Write-Host "Missing: $cmd - $hint" -ForegroundColor Red; exit 1 } }

Write-Host "`n== Checking tools ==" -ForegroundColor Cyan
Need node   "Install Node.js 20 or newer from https://nodejs.org"
Need python "Install Python 3.12 from https://www.python.org (tick 'Add to PATH')"
$hasDocker = [bool](Get-Command docker -ErrorAction SilentlyContinue)
node -v; python --version

Write-Host "`n== Coding agents ==" -ForegroundColor Cyan
& "$PSScriptRoot\install-agents.ps1"

Write-Host "`n== Environment files ==" -ForegroundColor Cyan
if (-not (Test-Path services\api\.env)) {
  Copy-Item services\api\.env.example services\api\.env
  $secret = -join ((48..57 + 65..90 + 97..122) | Get-Random -Count 64 | ForEach-Object { [char]$_ })
  $rev = -join ((48..57 + 97..122) | Get-Random -Count 32 | ForEach-Object { [char]$_ })
  (Get-Content services\api\.env) -replace 'SECRET_KEY=.*', "SECRET_KEY=$secret" -replace 'REVALIDATE_SECRET=.*', "REVALIDATE_SECRET=$rev" | Set-Content services\api\.env
  Copy-Item apps\web\.env.example apps\web\.env.local -Force
  (Get-Content apps\web\.env.local) -replace 'REVALIDATE_SECRET=.*', "REVALIDATE_SECRET=$rev" | Set-Content apps\web\.env.local
  Copy-Item apps\erp\.env.example apps\erp\.env.local -Force
  Write-Host "Created .env files with fresh secrets."
}

Write-Host "`n== Database ==" -ForegroundColor Cyan
if ($hasDocker) {
  docker compose -f infra\docker-compose.yml up -d
  Start-Sleep -Seconds 5
} else {
  Write-Host "Docker not found. Either install Docker Desktop, or install PostgreSQL 16 yourself and set DATABASE_URL in services\api\.env (a free Neon database also works)." -ForegroundColor Yellow
}

Write-Host "`n== Python API ==" -ForegroundColor Cyan
Push-Location services\api
if (-not (Test-Path .venv)) { python -m venv .venv }
.\.venv\Scripts\python -m pip install --upgrade pip
.\.venv\Scripts\pip install -r requirements-dev.txt
.\.venv\Scripts\python -m playwright install chromium
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m seeds.run --with-samples
Pop-Location

Write-Host "`n== Node apps (website + ERP) ==" -ForegroundColor Cyan
npm install

Write-Host "`nAll set!  Start everything with:  npm run dev" -ForegroundColor Green
Write-Host "  Website  http://localhost:3000"
Write-Host "  ERP      http://localhost:3001   (admin@apexoraholidays.com / ChangeMe@123 - change it!)"
Write-Host "  API docs http://localhost:8000/docs"
Write-Host "  Emails   http://localhost:8025  (Mailpit, if Docker is running)"
