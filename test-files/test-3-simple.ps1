# Simple test for user creation
$loginBody = @{
    email = "elena.rodriguez@extensionlabs.edu"
    password = "superadmin123"
} | ConvertTo-Json

Write-Host "Logging in as SUPER_ADMIN..."
$loginResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/auth/login" -Method Post -ContentType "application/json" -Body $loginBody
$token = $loginResponse.token

$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

Write-Host "Creating new faculty user..."
$newUserBody = @{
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
    $createResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/user" -Method Post -Headers $headers -Body $newUserBody
    Write-Host "User created successfully!"
    Write-Host "User ID: $($createResponse._id)"
    Write-Host "Name: $($createResponse.name)"
    Write-Host "Email: $($createResponse.email)"
    Write-Host "Role: $($createResponse.role)"
    
    # Test login with new user
    $newLoginBody = @{
        email = "sarah.johnson@extensionlabs.edu"
        password = "faculty123"
    } | ConvertTo-Json
    
    $newLoginResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/auth/login" -Method Post -ContentType "application/json" -Body $newLoginBody
    Write-Host "New user login successful!"
    Write-Host "User Role: $($newLoginResponse.user.role)"
    Write-Host "User Department: $($newLoginResponse.user.university.department)"
    
} catch {
    Write-Host "Error: $($_.Exception.Message)"
}