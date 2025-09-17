# Test 1: Change student to faculty role
Write-Host "`n=== TEST 1: Change Student to Faculty Role ===" -ForegroundColor Cyan

# Login to get token
Write-Host "`nLogging in as SUPER_ADMIN..." -ForegroundColor Yellow
$body = @{
    email = "elena.rodriguez@extensionlabs.edu"
    password = "superadmin123"
} | ConvertTo-Json
$loginResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/auth/login" -Method Post -ContentType "application/json" -Body $body
$token = $loginResponse.token

# Get current user details
Write-Host "`nGetting current user details for manthantiwari@zohomail.in..." -ForegroundColor Yellow
$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}
$usersResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/university/admin/users" -Method Get -Headers $headers
$targetUser = $usersResponse.data.users | Where-Object { $_.email -eq "manthantiwari@zohomail.in" }

if ($targetUser) {
    Write-Host "Current user details:" -ForegroundColor Yellow
    Write-Host "  Name: $($targetUser.name)"
    Write-Host "  Email: $($targetUser.email)"
    Write-Host "  Current Role: $($targetUser.role)"
    Write-Host "  Department: $($targetUser.department)"
    Write-Host "  Status: $($targetUser.status)"
    
    # Update user role to faculty
    Write-Host "`nUpdating user role to faculty..." -ForegroundColor Yellow
    $updateBody = @{
        role = "faculty"
        department = "Computer Science"
        status = "active"
    } | ConvertTo-Json
    
    try {
        $updateResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/university/admin/users/$($targetUser._id)" -Method Put -Headers $headers -Body $updateBody
        Write-Host "✅ User role updated successfully!" -ForegroundColor Green
        
        # Verify the update
        Write-Host "`nVerifying update..." -ForegroundColor Yellow
        $updatedUser = Invoke-RestMethod -Uri "http://localhost:3080/api/university/admin/users/$($targetUser._id)" -Method Get -Headers $headers
        Write-Host "Updated user details:" -ForegroundColor Green
        Write-Host "  Name: $($updatedUser.data.user.name)"
        Write-Host "  Email: $($updatedUser.data.user.email)"
        Write-Host "  New Role: $($updatedUser.data.user.role)"
        Write-Host "  Department: $($updatedUser.data.user.department)"
        Write-Host "  Status: $($updatedUser.data.user.status)"
        
        # Test permissions by trying to access faculty-only endpoint
        Write-Host "`nTesting faculty permissions..." -ForegroundColor Yellow
        try {
            $facultyTest = Invoke-RestMethod -Uri "http://localhost:3080/api/university/faculty/dashboard" -Method Get -Headers $headers
            Write-Host "❌ Error: Faculty endpoint accessible by SUPER_ADMIN (this is expected)" -ForegroundColor Red
        } catch {
            if ($_.Exception.Message -match "403") {
                Write-Host "✅ Faculty permissions properly restricted" -ForegroundColor Green
            } else {
                Write-Host "⚠️  Unexpected error: $($_.Exception.Message)" -ForegroundColor Yellow
            }
        }
        
    } catch {
        Write-Host "❌ Failed to update user role: $($_.Exception.Message)" -ForegroundColor Red
    }
} else {
    Write-Host "❌ User not found!" -ForegroundColor Red
}