# Test university user creation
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

Write-Host "Creating new faculty user via university admin..."
$newUserBody = @{
    name = "Dr. Sarah Johnson"
    email = "sarah.johnson@extensionlabs.edu"
    password = "faculty123"
    role = "FACULTY"
    department = "Computer Science"
    status = "active"
    position = "Associate Professor"
} | ConvertTo-Json

try {
    $createResponse = Invoke-RestMethod -Uri "http://localhost:3080/api/university/admin/users" -Method Post -Headers $headers -Body $newUserBody
    Write-Host "User created successfully!"
    Write-Host "User ID: $($createResponse.user._id)"
    Write-Host "Name: $($createResponse.user.name)"
    Write-Host "Email: $($createResponse.user.email)"
    Write-Host "Role: $($createResponse.user.role)"
    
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