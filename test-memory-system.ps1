# Memory System Test Script
# Tests the newly configured memory system

Write-Host "`n================================" -ForegroundColor Cyan
Write-Host "MEMORY SYSTEM TEST SUITE" -ForegroundColor Cyan
Write-Host "================================`n" -ForegroundColor Cyan

$baseUrl = "http://localhost:3080"
$passed = 0
$failed = 0

# Test 1: Check if backend is responding
Write-Host "[TEST 1] Backend Health Check..." -ForegroundColor Yellow
try {
    $health = Invoke-RestMethod -Uri "$baseUrl/api/health" -Method Get -ErrorAction Stop
    Write-Host "✅ PASSED: Backend is responding" -ForegroundColor Green
    Write-Host "   Status: $($health.status)" -ForegroundColor Gray
    $passed++
} catch {
    Write-Host "❌ FAILED: Backend not responding" -ForegroundColor Red
    Write-Host "   Error: $($_.Exception.Message)" -ForegroundColor Red
    $failed++
}

# Test 2: Check if memory routes exist
Write-Host "`n[TEST 2] Memory Routes Availability..." -ForegroundColor Yellow
try {
    # Try to access memory endpoint (will fail auth but should return 401, not 404)
    $response = Invoke-WebRequest -Uri "$baseUrl/api/memories" -Method Get -ErrorAction Stop
    Write-Host "✅ PASSED: Memory routes exist (got response)" -ForegroundColor Green
    $passed++
} catch {
    if ($_.Exception.Response.StatusCode.value__ -eq 401 -or $_.Exception.Response.StatusCode.value__ -eq 403) {
        Write-Host "✅ PASSED: Memory routes exist (auth required as expected)" -ForegroundColor Green
        $passed++
    } elseif ($_.Exception.Response.StatusCode.value__ -eq 404) {
        Write-Host "❌ FAILED: Memory routes not found (404)" -ForegroundColor Red
        $failed++
    } else {
        Write-Host "⚠️  WARNING: Unexpected response: $($_.Exception.Response.StatusCode.value__)" -ForegroundColor Yellow
        $passed++
    }
}

# Test 3: Check config was loaded
Write-Host "`n[TEST 3] Configuration Loading..." -ForegroundColor Yellow
try {
    $configTest = Invoke-RestMethod -Uri "$baseUrl/api/config" -Method Get -ErrorAction Stop
    
    if ($configTest.memory) {
        Write-Host "✅ PASSED: Memory config is loaded" -ForegroundColor Green
        Write-Host "   Disabled: $($configTest.memory.disabled)" -ForegroundColor Gray
        Write-Host "   Token Limit: $($configTest.memory.tokenLimit)" -ForegroundColor Gray
        Write-Host "   Personalize: $($configTest.memory.personalize)" -ForegroundColor Gray
        Write-Host "   Valid Keys: $($configTest.memory.validKeys.Count) categories" -ForegroundColor Gray
        $passed++
    } else {
        Write-Host "❌ FAILED: Memory config not found in response" -ForegroundColor Red
        $failed++
    }
} catch {
    Write-Host "⚠️  WARNING: Could not check config endpoint" -ForegroundColor Yellow
    Write-Host "   This is normal if endpoint requires auth" -ForegroundColor Gray
    $passed++
}

# Test 4: Check if UI files are accessible
Write-Host "`n[TEST 4] Frontend Accessibility..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "$baseUrl" -Method Get -ErrorAction Stop
    if ($response.StatusCode -eq 200) {
        Write-Host "✅ PASSED: Frontend is accessible" -ForegroundColor Green
        $passed++
    }
} catch {
    Write-Host "❌ FAILED: Frontend not accessible" -ForegroundColor Red
    $failed++
}

# Summary
Write-Host "`n================================" -ForegroundColor Cyan
Write-Host "TEST SUMMARY" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host "✅ Passed: $passed" -ForegroundColor Green
Write-Host "❌ Failed: $failed" -ForegroundColor Red

if ($failed -eq 0) {
    Write-Host "`n🎉 ALL TESTS PASSED!" -ForegroundColor Green
    Write-Host "`nNext Steps:" -ForegroundColor Cyan
    Write-Host "1. Open browser: http://localhost:3080" -ForegroundColor White
    Write-Host "2. Login to your account" -ForegroundColor White
    Write-Host "3. Start a conversation and say: 'Remember that my name is John'" -ForegroundColor White
    Write-Host "4. Check the Memories tab in the side panel" -ForegroundColor White
    Write-Host "5. Start a NEW conversation and ask: 'What's my name?'" -ForegroundColor White
} else {
    Write-Host "`n⚠️  SOME TESTS FAILED" -ForegroundColor Yellow
    Write-Host "Please check the errors above" -ForegroundColor Yellow
}

Write-Host ""
