$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting PulseRFM Backend (FastAPI on http://127.0.0.1:8000)..." -ForegroundColor Cyan
$BackendCmd = "cd '$Root\backend'; if (Test-Path '.\.venv\Scripts\python.exe') { .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000 } else { python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000 }"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $BackendCmd

Start-Sleep -Seconds 2

Write-Host "Starting PulseRFM Frontend (Vite on http://localhost:5173)..." -ForegroundColor Green
$FrontendCmd = "cd '$Root\frontend'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $FrontendCmd

Write-Host "Both servers launched! Open http://localhost:5173 in your browser." -ForegroundColor Yellow
