# Test 3: User Creation Workflow
# Testing creation of a new faculty user with department assignment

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

# 2. Check if user creation endpoint exists
Write-Host "`n🔍 Checking user creation endpoint..." -ForegroundColor Yellow

# Test standard user creation
$newUser = @{
    name = "Dr. Sarah Johnson"
    email = "sarah.johnson@extensionlabs.edu"
    password = "faculty123"
    role = "FACULTY"
    university = @{
        department = "Computer Science"
        status = "active"
        position = "Associate Professor"
        joinDate = (Get-Date).ToString("yyyy-MM-dd")
    }
} | ConvertTo-Json

try {
    Write-Host "📝 Creating new faculty user..." -ForegroundColor Yellow
    $createResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/user" -Method Post -Headers $headers -Body $newUser
    Write-Host "✅ User created successfully!" -ForegroundColor Green
    Write-Host "User ID: $($createResponse._id)" -ForegroundColor Cyan
    Write-Host "Name: $($createResponse.name)" -ForegroundColor Cyan
    Write-Host "Email: $($createResponse.email)" -ForegroundColor Cyan
    Write-Host "Role: $($createResponse.role)" -ForegroundColor Cyan
    if ($createResponse.university) {
        Write-Host "Department: $($createResponse.university.department)" -ForegroundColor Cyan
        Write-Host "Position: $($createResponse.university.position)" -ForegroundColor Cyan
        Write-Host "Status: $($createResponse.university.status)" -ForegroundColor Cyan
    }
} catch {
    Write-Host "❌ User creation failed: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response) {
        $statusCode = $_.Exception.Response.StatusCode
        $stream = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        $responseBody = $reader.ReadToEnd()
        Write-Host "Status Code: $statusCode" -ForegroundColor Red
        Write-Host "Response: $responseBody" -ForegroundColor Red
    }
}

# 3. Test university-specific user creation if standard doesn't work
Write-Host "`n🎓 Testing university-specific user creation..." -ForegroundColor Yellow

$uniUser = @{
    name = "Dr. Michael Chen"
    email = "michael.chen@extensionlabs.edu"
    password = "faculty123"
    role = "FACULTY"
    department = "Computer Science"
    position = "Assistant Professor"
    status = "active"
    quota = @{
        monthlyApiCalls = 10000
        monthlyTokens = 500000
        maxConversations = 100
    }
} | ConvertTo-Json

try {
    $uniCreateResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/university/admin/users" -Method Post -Headers $headers -Body $uniUser
    Write-Host "✅ University user created successfully!" -ForegroundColor Green
    Write-Host "User ID: $($uniCreateResponse._id)" -ForegroundColor Cyan
    Write-Host "Name: $($uniCreateResponse.name)" -ForegroundColor Cyan
    Write-Host "Email: $($uniCreateResponse.email)" -ForegroundColor Cyan
    Write-Host "Department: $($uniCreateResponse.department)" -ForegroundColor Cyan
    Write-Host "Position: $($uniCreateResponse.position)" -ForegroundColor Cyan
} catch {
    Write-Host "❌ University user creation failed: $($_.Exception.Message)" -ForegroundColor Red
}

# 4. Verify user can login with new credentials
Write-Host "`n🔐 Testing new user login..." -ForegroundColor Yellow
$loginNew = @{
    email = "sarah.johnson@extensionlabs.edu"
    password = "faculty123"
} | ConvertTo-Json

try {
    $newLoginResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/auth/login" -Method Post -ContentType "application/json" -Body $loginNew
    Write-Host "✅ New user login successful!" -ForegroundColor Green
    Write-Host "User: $($newLoginResponse.user.email)" -ForegroundColor Cyan
    Write-Host "Role: $($newLoginResponse.user.role)" -ForegroundColor Cyan
    if ($newLoginResponse.user.university) {
        Write-Host "Department: $($newLoginResponse.user.university.department)" -ForegroundColor Cyan
    }
} catch {
    Write-Host "❌ New user login failed: $($_.Exception.Message)" -ForegroundColor Red
}

# 5. Check user list to verify creation
Write-Host "`n📋 Verifying user in user list..." -ForegroundColor Yellow
try {
    $usersResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/users" -Method Get -Headers $headers
    $createdUser = $usersResponse.users | Where-Object { $_.email -eq "sarah.johnson@extensionlabs.edu" }
    if ($createdUser) {
        Write-Host "✅ User found in system!" -ForegroundColor Green
        Write-Host "User ID: $($createdUser._id)" -ForegroundColor Cyan
        Write-Host "Name: $($createdUser.name)" -ForegroundColor Cyan
        Write-Host "Email: $($createdUser.email)" -ForegroundColor Cyan
        Write-Host "Role: $($createdUser.role)" -ForegroundColor Cyan
    } else {
        Write-Host "❌ User not found in system" -ForegroundColor Red
    }
} catch {
    Write-Host "❌ Failed to retrieve user list: $($_.Exception.Message)" -ForegroundColor Red
}

# 6. Check university quota assignment
Write-Host "`nChecking university quota assignment..." -ForegroundColor Yellow
try {
    # Get user details to check quota
    $userDetails = Invoke-RestMethod -Uri "http://localhost:3080/api/user/$($createdUser._id)" -Method Get -Headers $headers
    if ($userDetails.university -and $userDetails.university.quota) {
        Write-Host "University quota assigned!" -ForegroundColor Green
        Write-Host "Monthly API Calls: $($userDetails.university.quota.monthlyApiCalls)" -ForegroundColor Cyan
        Write-Host "Monthly Tokens: $($userDetails.university.quota.monthlyTokens)" -ForegroundColor Cyan
        Write-Host "Max Conversations: $($userDetails.university.quota.maxConversations)" -ForegroundColor Cyan
    } else {
        Write-Host "No specific university quota found" -ForegroundColor Yellow
    }
} catch {
    Write-Host "Failed to check user quota: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "`nTest 3 completed!" -ForegroundColor Green