$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "Backend"
$frontend = Join-Path $root "Frontend"
$python = Join-Path $backend "venv\Scripts\python.exe"

if (-not (Test-Path $python)) {
    throw "Backend virtual environment not found at $python"
}

function Test-Port($port) {
    return $null -ne (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
}

if (-not (Test-Port 8000)) {
    Start-Process -FilePath $python -WorkingDirectory $backend `
        -ArgumentList "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000"
}

if (-not (Test-Port 5173)) {
    Start-Process -FilePath "npm.cmd" -WorkingDirectory $frontend `
        -ArgumentList "run", "dev", "--", "--host", "127.0.0.1", "--port", "5173"
}

$ready = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
    Start-Sleep -Seconds 1
    try {
        $health = Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:8000/health"
        $page = Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:5173"
        if ($health.StatusCode -eq 200 -and $page.StatusCode -eq 200) {
            $ready = $true
            break
        }
    } catch {
        # Services are still starting.
    }
}

if (-not $ready) {
    throw "StudyMind did not become ready. Check the backend and frontend terminal windows."
}

Write-Host "StudyMind is running:"
Write-Host "  Website: http://127.0.0.1:5173"
Write-Host "  API:     http://127.0.0.1:8000/health"
Start-Process "http://127.0.0.1:5173"
