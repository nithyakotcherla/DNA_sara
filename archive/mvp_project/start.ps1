# NTD Scout - Start both servers
# Run from mvp_project\ directory

Write-Host "Starting NTD Scout..." -ForegroundColor Cyan

# Start backend
$backendJob = Start-Job -ScriptBlock {
    Set-Location "e:\aal\mvp_project\backend"
    & "e:\aal\venv\Scripts\python.exe" -m uvicorn main:app --reload --port 8000
}

Write-Host "Backend starting on http://localhost:8000" -ForegroundColor Green
Start-Sleep -Seconds 3

# Start frontend
$frontendJob = Start-Job -ScriptBlock {
    Set-Location "e:\aal\mvp_project\frontend"
    npm run dev
}

Write-Host "Frontend starting on http://localhost:5173" -ForegroundColor Green
Write-Host ""
Write-Host "Press Ctrl+C to stop both servers" -ForegroundColor Yellow

try {
    while ($true) {
        Receive-Job -Job $backendJob | Write-Host -ForegroundColor Gray
        Receive-Job -Job $frontendJob | Write-Host -ForegroundColor Gray
        Start-Sleep -Seconds 2
    }
} finally {
    Stop-Job -Job $backendJob, $frontendJob
    Remove-Job -Job $backendJob, $frontendJob
}
