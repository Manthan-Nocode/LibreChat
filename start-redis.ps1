# LibreChat Redis Startup Script
Write-Host "Checking Redis Status..." -ForegroundColor Cyan
$redisStatus = wsl -d Ubuntu -e bash -c "pgrep redis-server"
if ($LASTEXITCODE -ne 0) {
    Write-Host "Redis not running. Starting..." -ForegroundColor Yellow
    wsl -d Ubuntu -e bash -c "sudo service redis-server start"
    Start-Sleep -Seconds 2
}
$pingResult = wsl -d Ubuntu -e bash -c "redis-cli ping"
if ($pingResult -eq "PONG") {
    $wslIp = (wsl -d Ubuntu hostname -I).Trim()
    Write-Host "Redis is ready at $wslIp:6379" -ForegroundColor Green
} else {
    Write-Host "Redis error" -ForegroundColor Red
}
