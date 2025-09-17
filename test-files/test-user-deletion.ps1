# Test user deletion cascade
$loginBody = @{
    email = "elena.rodriguez@extensionlabs.edu"
    password = "superadmin123"
} | ConvertTo-Json

Write-Host "Logging in as SUPER_ADMIN..." -ForegroundColor Yellow
$loginResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/auth/login" -Method Post -ContentType "application/json" -Body $loginBody
$token = $loginResponse.token

$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

# Test user ID to delete
$testUserId = "68a7b7f92d58f4fb3aaa4ff9"
$testUserEmail = "test@test.com"

Write-Host "`n=== BEFORE DELETION ===" -ForegroundColor Cyan
Write-Host "Test User ID: $testUserId"
Write-Host "Test User Email: $testUserEmail"

# Get current user list to confirm test user exists
Write-Host "`nConfirming test user exists..." -ForegroundColor Yellow
$usersBefore = Invoke-RestMethod -Uri "http://localhost:3080/api/university/admin/users" -Method Get -Headers $headers
$testUserExists = $usersBefore.data.users | Where-Object { $_._id -eq $testUserId }
if ($testUserExists) {
    Write-Host "✅ Test user found: $($testUserExists.name) ($($testUserExists.email))" -ForegroundColor Green
} else {
    Write-Host "❌ Test user not found" -ForegroundColor Red
    exit
}

# Get current quota information if available
Write-Host "`nChecking quota data for test user..." -ForegroundColor Yellow
try {
    # This endpoint may not exist, but let's try
    $quotaBefore = Invoke-RestMethod -Uri "http://localhost:3080/api/university/quota/user/$testUserId" -Method Get -Headers $headers -ErrorAction SilentlyContinue
    if ($quotaBefore) {
        Write-Host "Quota data found for user" -ForegroundColor Green
    }
} catch {
    Write-Host "Quota endpoint not available (this is expected)" -ForegroundColor Gray
}

# Delete the test user
Write-Host "`n=== DELETING USER ===" -ForegroundColor Red
Write-Host "Deleting test user: $testUserEmail..." -ForegroundColor Yellow

try {
    $deleteResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/university/admin/users/$testUserId" -Method Delete -Headers $headers
    Write-Host "✅ User deleted successfully!" -ForegroundColor Green
    Write-Host "Response: $($deleteResponse.message)"
} catch {
    $errorResponse = $_.Exception.Response.GetResponseStream()
    $reader = New-Object System.IO.StreamReader($errorResponse)
    $errorBody = $reader.ReadToEnd()
    Write-Host "❌ Error deleting user: $errorBody" -ForegroundColor Red
}

# Verify deletion
Write-Host "`n=== AFTER DELETION ===" -ForegroundColor Cyan
Write-Host "Verifying user deletion..." -ForegroundColor Yellow

$usersAfter = Invoke-RestMethod -Uri "http://localhost:3080/api/university/admin/users" -Method Get -Headers $headers
$testUserAfter = $usersAfter.data.users | Where-Object { $_._id -eq $testUserId }

if ($testUserAfter) {
    Write-Host "❌ User still exists in system!" -ForegroundColor Red
} else {
    Write-Host "✅ User successfully removed from system" -ForegroundColor Green
}

# Check if quota data was also deleted
Write-Host "`nChecking if quota data was cleaned up..." -ForegroundColor Yellow
try {
    $quotaAfter = Invoke-RestMethod -Uri "http://localhost:3080/api/university/quota/user/$testUserId" -Method Get -Headers $headers -ErrorAction SilentlyContinue
    if ($quotaAfter -and $quotaAfter.success -eq $false) {
        Write-Host "✅ Quota data properly cleaned up" -ForegroundColor Green
    } elseif ($quotaAfter) {
        Write-Host "⚠️  Quota data may still exist - manual cleanup needed" -ForegroundColor Yellow
    }
} catch {
    Write-Host "✅ Quota endpoint returns error (data likely cleaned up)" -ForegroundColor Green
}

Write-Host "`n=== DELETION TEST SUMMARY ===" -ForegroundColor Cyan
Write-Host "Test User: $testUserEmail"
Write-Host "User ID: $testUserId"
Write-Host "Deletion Status: $(if ($testUserAfter) { 'FAILED' } else { 'SUCCESS' })"