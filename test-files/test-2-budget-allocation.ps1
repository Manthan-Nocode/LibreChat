# Test 2: Department Budget Allocation Testing
# Testing Computer Science department budget modification and real-time updates

# 1. Login as SUPER_ADMIN
$loginBody = @{
    email = "elena.rodriguez@extensionlabs.edu"
    password = "superadmin123"
} | ConvertTo-Json

Write-Host "`n🔐 Logging in as SUPER_ADMIN..." -ForegroundColor Yellow
try {
    $loginResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/auth/login" -Method Post -ContentType "application/json" -Body $loginBody
    $token = $loginResponse.token
    $headers = @{
        'Authorization' = "Bearer $token"
        'Content-Type' = 'application/json'
    }
    Write-Host "✅ Login successful!" -ForegroundColor Green
    Write-Host "User: $($loginResponse.user.email)" -ForegroundColor Cyan
    Write-Host "Role: $($loginResponse.user.role)" -ForegroundColor Cyan
} catch {
    Write-Host "❌ Login failed: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# 2. Get current Computer Science department budget
Write-Host "`n💰 Getting Computer Science department budget..." -ForegroundColor Yellow
try {
    $budgetResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/university/budget?department=Computer%20Science" -Method Get -Headers $headers
    Write-Host "✅ Budget retrieved successfully!" -ForegroundColor Green
    Write-Host "Department: $($budgetResponse.department)" -ForegroundColor Cyan
    Write-Host "Total Budget: $($budgetResponse.totalBudget)" -ForegroundColor Cyan
    Write-Host "Allocated: $($budgetResponse.allocated)" -ForegroundColor Cyan
    Write-Host "Available: $($budgetResponse.available)" -ForegroundColor Cyan
    Write-Host "Utilization: $($budgetResponse.utilizationRate)%" -ForegroundColor Cyan
} catch {
    Write-Host "❌ Failed to get budget: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response) {
        $statusCode = $_.Exception.Response.StatusCode
        $stream = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        $responseBody = $reader.ReadToEnd()
        Write-Host "Status Code: $statusCode" -ForegroundColor Red
        Write-Host "Response: $responseBody" -ForegroundColor Red
    }
}

# 3. Modify the Computer Science department budget
Write-Host "`n✏️ Modifying Computer Science department budget..." -ForegroundColor Yellow
$updateBody = @{
    totalBudget = 85000
    allocations = @{
        premium = 51000      # 60%
        costOptimized = 25500 # 30%
        emergency = 8500      # 10%
    }
    notes = "Budget increase for AI lab equipment and research projects"
} | ConvertTo-Json

try {
    $updateResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/university/budget/Computer%20Science" -Method Put -Headers $headers -Body $updateBody
    Write-Host "✅ Budget updated successfully!" -ForegroundColor Green
    Write-Host "New Total Budget: $($updateResponse.totalBudget)" -ForegroundColor Cyan
    Write-Host "Previous Budget: $($updateResponse.previousTotalBudget)" -ForegroundColor Cyan
    Write-Host "Change: +$($updateResponse.totalBudget - $updateResponse.previousTotalBudget)" -ForegroundColor Cyan
} catch {
    Write-Host "❌ Failed to update budget: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response) {
        $statusCode = $_.Exception.Response.StatusCode
        $stream = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        $responseBody = $reader.ReadToEnd()
        Write-Host "Status Code: $statusCode" -ForegroundColor Red
        Write-Host "Response: $responseBody" -ForegroundColor Red
    }
}

# 4. Verify the budget change
Write-Host "`n🔍 Verifying budget change..." -ForegroundColor Yellow
try {
    $verifyResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/university/budget?department=Computer%20Science" -Method Get -Headers $headers
    Write-Host "✅ Verification successful!" -ForegroundColor Green
    Write-Host "Updated Total Budget: $($verifyResponse.totalBudget)" -ForegroundColor Cyan
    Write-Host "Premium Allocation: $($verifyResponse.allocations.premium)" -ForegroundColor Cyan
    Write-Host "Cost-Optimized Allocation: $($verifyResponse.allocations.costOptimized)" -ForegroundColor Cyan
    Write-Host "Emergency Allocation: $($verifyResponse.allocations.emergency)" -ForegroundColor Cyan
    Write-Host "Notes: $($verifyResponse.notes)" -ForegroundColor Cyan
    
    # Check if budget update is reflected in real-time
    if ($verifyResponse.totalBudget -eq 85000) {
        Write-Host "✅ Real-time update confirmed!" -ForegroundColor Green
    } else {
        Write-Host "❌ Real-time update failed!" -ForegroundColor Red
    }
} catch {
    Write-Host "❌ Verification failed: $($_.Exception.Message)" -ForegroundColor Red
}

# 5. Get all budgets to see the overview
Write-Host "`n📊 Getting all budgets overview..." -ForegroundColor Yellow
try {
    $allBudgetsResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/university/budget" -Method Get -Headers $headers
    Write-Host "✅ All budgets retrieved!" -ForegroundColor Green
    Write-Host "Total University Budget: $($allBudgetsResponse.totalUniversityBudget)" -ForegroundColor Cyan
    Write-Host "Number of Departments: $($allBudgetsResponse.departments.Count)" -ForegroundColor Cyan
    Write-Host "`nDepartment Breakdown:" -ForegroundColor Yellow
    foreach ($dept in $allBudgetsResponse.departments) {
        Write-Host "  - $($dept.name): $($dept.totalBudget) (Utilization: $($dept.utilizationRate)%)" -ForegroundColor White
    }
} catch {
    Write-Host "❌ Failed to get all budgets: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "`n🎉 Test 2 completed!" -ForegroundColor Green