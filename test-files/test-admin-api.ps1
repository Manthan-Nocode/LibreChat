# Test University Admin API
Write-Host "Testing University Admin API with manthantiwari@zohomail.in" -ForegroundColor Green

# Login to get token
Write-Host "`nLogging in..." -ForegroundColor Yellow
$body = @{
    email = "elena.rodriguez@extensionlabs.edu"
    password = "superadmin123"
} | ConvertTo-Json
$loginResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/auth/login" -Method Post -ContentType "application/json" -Body $body

$token = $loginResponse.token
Write-Host "Token received: $($token.Substring(0, 50))..." -ForegroundColor Green

# Test admin dashboard
Write-Host "`nTesting admin dashboard..." -ForegroundColor Yellow
$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}
try {
    $dashboard = Invoke-RestMethod -Uri "http://localhost:3080/api/university/admin/dashboard" -Method Get -Headers $headers
    $dashboard | ConvertTo-Json -Depth 10
} catch {
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}

# Test users endpoint
Write-Host "`nTesting users endpoint..." -ForegroundColor Yellow
try {
    $users = Invoke-RestMethod -Uri "http://localhost:3080/api/university/admin/users" -Method Get -Headers $headers
    $users | ConvertTo-Json -Depth 10
} catch {
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}

# Test departments endpoint
Write-Host "`nTesting departments endpoint..." -ForegroundColor Yellow
try {
    $depts = Invoke-RestMethod -Uri "http://localhost:3080/api/university/admin/departments" -Method Get -Headers $headers
    $depts | ConvertTo-Json -Depth 10
} catch {
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}

# Test budgets endpoint
Write-Host "`nTesting budgets endpoint..." -ForegroundColor Yellow
try {
    $budgets = Invoke-RestMethod -Uri "http://localhost:3080/api/university/admin/budgets" -Method Get -Headers $headers
    $budgets | ConvertTo-Json -Depth 10
} catch {
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}