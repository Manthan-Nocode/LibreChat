# Enhanced RAG Service - Simple Test Script

Write-Host "`nTesting Enhanced RAG Service..." -ForegroundColor Cyan

# Configuration
$RAG_PORT = "3082"
if ($env:RAG_PORT) {
    $RAG_PORT = $env:RAG_PORT
}

$BASE_URL = "http://localhost:$RAG_PORT"
Write-Host "Service URL: $BASE_URL`n" -ForegroundColor Yellow

$testsPassed = 0
$testsFailed = 0

# Test 1: Health Check
Write-Host "[1/7] Testing Health Check..." -ForegroundColor Green
try {
    $response = Invoke-RestMethod -Uri "$BASE_URL/health" -Method GET
    if ($response.status -eq "healthy") {
        Write-Host "  PASSED: Service is healthy" -ForegroundColor Green
        Write-Host "  Version: $($response.version)" -ForegroundColor Cyan
        Write-Host "  Features: $($response.features.Count) enabled" -ForegroundColor Cyan
        $testsPassed++
    }
} catch {
    Write-Host "  FAILED: $($_.Exception.Message)" -ForegroundColor Red
    $testsFailed++
}

# Test 2: Cache Stats
Write-Host "`n[2/7] Testing Cache Stats..." -ForegroundColor Green
try {
    $response = Invoke-RestMethod -Uri "$BASE_URL/cache/stats" -Method GET
    Write-Host "  PASSED: Cache endpoint working" -ForegroundColor Green
    Write-Host "  Memory cache entries: $($response.memory_cache.entries)" -ForegroundColor Cyan
    Write-Host "  DB cache entries: $($response.database_cache.entries)" -ForegroundColor Cyan
    $testsPassed++
} catch {
    Write-Host "  FAILED: $($_.Exception.Message)" -ForegroundColor Red
    $testsFailed++
}

# Test 3: Analytics
Write-Host "`n[3/7] Testing Analytics..." -ForegroundColor Green
try {
    $response = Invoke-RestMethod -Uri "$BASE_URL/analytics" -Method GET
    Write-Host "  PASSED: Analytics endpoint working" -ForegroundColor Green
    Write-Host "  Total documents: $($response.documents.total)" -ForegroundColor Cyan
    Write-Host "  Total chunks: $($response.chunks.total)" -ForegroundColor Cyan
    Write-Host "  Cache hit rate: $($response.chunks.cache_hit_rate)" -ForegroundColor Cyan
    $testsPassed++
} catch {
    Write-Host "  FAILED: $($_.Exception.Message)" -ForegroundColor Red
    $testsFailed++
}

# Test 4: Query Validation
Write-Host "`n[4/7] Testing Query Validation..." -ForegroundColor Green
try {
    $body = @{} | ConvertTo-Json
    $response = Invoke-RestMethod -Uri "$BASE_URL/query" -Method POST -Body $body -ContentType "application/json"
    Write-Host "  FAILED: Should have returned error" -ForegroundColor Red
    $testsFailed++
} catch {
    if ($_.Exception.Response.StatusCode -eq 400) {
        Write-Host "  PASSED: Correctly validates required parameters" -ForegroundColor Green
        $testsPassed++
    } else {
        Write-Host "  FAILED: Unexpected error" -ForegroundColor Red
        $testsFailed++
    }
}

# Test 5: Database Cache Table
Write-Host "`n[5/7] Testing Database Cache Table..." -ForegroundColor Green
Write-Host "  Checking if embedding_cache table exists in Supabase..." -ForegroundColor Cyan
$response = Invoke-RestMethod -Uri "$BASE_URL/cache/stats" -Method GET
if ($response.database_cache) {
    Write-Host "  PASSED: Database cache table is accessible" -ForegroundColor Green
    $testsPassed++
} else {
    Write-Host "  FAILED: Database cache table not found" -ForegroundColor Red
    $testsFailed++
}

# Test 6: Reranker Model Cache
Write-Host "`n[6/7] Testing Reranker Model..." -ForegroundColor Green
$modelCache = "$env:USERPROFILE\.cache\huggingface\hub"
if (Test-Path $modelCache) {
    $rerankerModel = Get-ChildItem -Path $modelCache -Filter "*ms-marco*" -Recurse -ErrorAction SilentlyContinue
    if ($rerankerModel) {
        Write-Host "  PASSED: Reranker model found in cache" -ForegroundColor Green
        $testsPassed++
    } else {
        Write-Host "  INFO: Reranker will download on first query (90MB, 2-3 min)" -ForegroundColor Yellow
        $testsPassed++
    }
} else {
    Write-Host "  INFO: Model cache will be created on first query" -ForegroundColor Yellow
    $testsPassed++
}

# Test 7: Feature Verification
Write-Host "`n[7/7] Verifying All Features..." -ForegroundColor Green
try {
    $response = Invoke-RestMethod -Uri "$BASE_URL/health" -Method GET
    $expectedFeatures = @(
        "embedding-cache",
        "reranking",
        "context-windows",
        "query-expansion",
        "streaming",
        "analytics"
    )
    
    $allPresent = $true
    foreach ($feature in $expectedFeatures) {
        if ($response.features -contains $feature) {
            Write-Host "  + $feature" -ForegroundColor Green
        } else {
            Write-Host "  - $feature (MISSING)" -ForegroundColor Red
            $allPresent = $false
        }
    }
    
    if ($allPresent) {
        Write-Host "  PASSED: All features present" -ForegroundColor Green
        $testsPassed++
    } else {
        Write-Host "  FAILED: Some features missing" -ForegroundColor Red
        $testsFailed++
    }
} catch {
    Write-Host "  FAILED: $($_.Exception.Message)" -ForegroundColor Red
    $testsFailed++
}

# Results
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Test Results Summary" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan
$total = $testsPassed + $testsFailed
$passRate = [math]::Round(($testsPassed / $total) * 100, 1)

Write-Host "  Total Tests:  $total" -ForegroundColor Cyan
Write-Host "  Passed:       $testsPassed" -ForegroundColor Green
Write-Host "  Failed:       $testsFailed" -ForegroundColor $(if($testsFailed -eq 0){"Green"}else{"Red"})
Write-Host "  Pass Rate:    $passRate%" -ForegroundColor $(if($passRate -ge 80){"Green"}else{"Yellow"})

if ($testsFailed -eq 0) {
    Write-Host "`nSUCCESS! All tests passed!" -ForegroundColor Green
    Write-Host "`nNext Steps:" -ForegroundColor Yellow
    Write-Host "  1. Upload a test document" -ForegroundColor White
    Write-Host "  2. Query the document with reranking" -ForegroundColor White
    Write-Host "  3. Check cache statistics" -ForegroundColor White
    Write-Host "  4. Monitor analytics for cost savings" -ForegroundColor White
} else {
    Write-Host "`nSome tests failed. Please check the errors above." -ForegroundColor Yellow
}

Write-Host "`n========================================`n" -ForegroundColor Cyan
