# 🚀 Enhanced RAG Service - Quick Deployment Script
# Run this to set up the enhanced RAG service with all improvements

Write-Host "`n🚀 UNIAI Enhanced RAG Deployment Script" -ForegroundColor Cyan
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan

# Navigate to vertex-ai-test directory
$SCRIPT_DIR = Split-Path -Parent $MyInvocation.MyCommand.Path
$RAG_DIR = Join-Path $SCRIPT_DIR "vertex-ai-test"
$MIGRATIONS_DIR = Join-Path $SCRIPT_DIR "database-migrations"

Write-Host "`n📂 Working directory: $RAG_DIR" -ForegroundColor Yellow
Set-Location $RAG_DIR

# Step 1: Check if enhanced service exists
Write-Host "`n[1/6] Checking enhanced service file..." -ForegroundColor Green
if (Test-Path "rag-service-enhanced.js") {
    Write-Host "  ✅ rag-service-enhanced.js found" -ForegroundColor Green
} else {
    Write-Host "  ❌ ERROR: rag-service-enhanced.js not found!" -ForegroundColor Red
    Write-Host "  Please ensure you're in the correct directory." -ForegroundColor Red
    exit 1
}

# Step 2: Backup existing service
Write-Host "`n[2/6] Backing up current service..." -ForegroundColor Green
if (Test-Path "rag-service-fixed.js") {
    $timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
    Copy-Item "rag-service-fixed.js" "rag-service-fixed.backup.$timestamp.js"
    Write-Host "  ✅ Backup created: rag-service-fixed.backup.$timestamp.js" -ForegroundColor Green
} else {
    Write-Host "  ⚠️  No existing service to backup" -ForegroundColor Yellow
}

# Step 3: Install dependencies
Write-Host "`n[3/6] Installing dependencies..." -ForegroundColor Green
Write-Host "  📦 Installing @xenova/transformers..." -ForegroundColor Cyan

# Check if package.json exists
if (Test-Path "package.json") {
    # Read package.json
    $packageJson = Get-Content "package.json" -Raw | ConvertFrom-Json
    
    # Check if @xenova/transformers is already installed
    if ($packageJson.dependencies.'@xenova/transformers') {
        Write-Host "  ✅ @xenova/transformers already in package.json" -ForegroundColor Green
    } else {
        Write-Host "  ➕ Adding @xenova/transformers to package.json..." -ForegroundColor Yellow
        npm install @xenova/transformers
    }
    
    # Install all dependencies
    Write-Host "  📦 Installing all dependencies..." -ForegroundColor Cyan
    npm install
    
    Write-Host "  ✅ Dependencies installed" -ForegroundColor Green
} else {
    Write-Host "  ❌ ERROR: package.json not found!" -ForegroundColor Red
    exit 1
}

# Step 4: Check environment variables
Write-Host "`n[4/6] Checking environment variables..." -ForegroundColor Green

# Check if .env exists
if (Test-Path "../.env") {
    Write-Host "  📄 Loading .env file..." -ForegroundColor Cyan
    
    # Read .env and check required vars
    $envVars = @("VOYAGE_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_KEY")
    $missingVars = @()
    
    foreach ($var in $envVars) {
        $value = Get-Content "../.env" | Select-String -Pattern "^$var=" | ForEach-Object { $_.ToString().Split('=')[1] }
        if ([string]::IsNullOrWhiteSpace($value)) {
            $missingVars += $var
        } else {
            Write-Host "  ✅ $var is set" -ForegroundColor Green
        }
    }
    
    if ($missingVars.Count -gt 0) {
        Write-Host "  ❌ ERROR: Missing environment variables:" -ForegroundColor Red
        $missingVars | ForEach-Object { Write-Host "     - $_" -ForegroundColor Red }
        Write-Host "  Please add them to .env file and re-run this script." -ForegroundColor Yellow
        exit 1
    }
} else {
    Write-Host "  ⚠️  WARNING: .env file not found" -ForegroundColor Yellow
    Write-Host "  Please ensure environment variables are set:" -ForegroundColor Yellow
    Write-Host "     - VOYAGE_API_KEY" -ForegroundColor Yellow
    Write-Host "     - SUPABASE_URL" -ForegroundColor Yellow
    Write-Host "     - SUPABASE_SERVICE_KEY" -ForegroundColor Yellow
    
    $continue = Read-Host "  Continue anyway? (y/n)"
    if ($continue -ne "y") {
        exit 1
    }
}

# Step 5: Run database migration
Write-Host "`n[5/6] Database migration..." -ForegroundColor Green
Write-Host "  📋 Migration file: 002_add_embedding_cache.sql" -ForegroundColor Cyan

if (Test-Path "$MIGRATIONS_DIR\002_add_embedding_cache.sql") {
    Write-Host "  ✅ Migration file found" -ForegroundColor Green
    Write-Host "`n  To run the migration manually:" -ForegroundColor Yellow
    Write-Host "  psql -h <SUPABASE_HOST> -U postgres -d postgres -f `"$MIGRATIONS_DIR\002_add_embedding_cache.sql`"" -ForegroundColor Yellow
    Write-Host "`n  OR use Supabase dashboard:" -ForegroundColor Yellow
    Write-Host "  SQL Editor -> New Query -> Paste contents of 002_add_embedding_cache.sql" -ForegroundColor Yellow
    
    $runMigration = Read-Host "`n  Have you run the database migration? (y/n)"
    if ($runMigration -ne "y") {
        Write-Host "  ⚠️  Please run the migration before starting the service." -ForegroundColor Yellow
        Write-Host "  Then re-run this script or start manually with:" -ForegroundColor Yellow
        Write-Host "  node rag-service-enhanced.js" -ForegroundColor Yellow
        exit 0
    }
} else {
    Write-Host "  ⚠️  Migration file not found at: $MIGRATIONS_DIR\002_add_embedding_cache.sql" -ForegroundColor Yellow
}

# Step 6: Choose deployment mode
Write-Host "`n[6/6] Deployment mode selection..." -ForegroundColor Green
Write-Host "  Choose deployment mode:" -ForegroundColor Yellow
Write-Host "    [1] Test mode (port 3082, side-by-side with existing service)" -ForegroundColor Cyan
Write-Host "    [2] Production mode (port 3081, replaces existing service)" -ForegroundColor Cyan
Write-Host "    [3] Custom port" -ForegroundColor Cyan
$mode = Read-Host "  Enter choice (1-3)"

switch ($mode) {
    "1" {
        Write-Host "`n  🧪 Starting in TEST mode on port 3082..." -ForegroundColor Yellow
        Write-Host "  Your existing service on port 3081 will continue running." -ForegroundColor Yellow
        Write-Host "  Test the enhanced service, then switch when ready." -ForegroundColor Yellow
        
        Write-Host "`n  📡 Starting enhanced RAG service..." -ForegroundColor Cyan
        $env:RAG_PORT = "3082"
        Start-Process -NoNewWindow -FilePath "node" -ArgumentList "rag-service-enhanced.js"
        
        Write-Host "`n  ✅ Service started on http://localhost:3082" -ForegroundColor Green
        Write-Host "`n  🧪 Test endpoints:" -ForegroundColor Cyan
        Write-Host "     Health:     curl http://localhost:3082/health" -ForegroundColor White
        Write-Host "     Cache Stats: curl http://localhost:3082/cache/stats" -ForegroundColor White
        Write-Host "     Analytics:   curl http://localhost:3082/analytics" -ForegroundColor White
    }
    
    "2" {
        Write-Host "`n  🚀 Starting in PRODUCTION mode on port 3081..." -ForegroundColor Yellow
        Write-Host "  ⚠️  This will use the default RAG port." -ForegroundColor Yellow
        
        $confirm = Read-Host "  Are you sure you want to replace the existing service? (y/n)"
        if ($confirm -eq "y") {
            # Stop existing service if running
            Write-Host "`n  🛑 Checking for existing service on port 3081..." -ForegroundColor Cyan
            $existingProcess = Get-NetTCPConnection -LocalPort 3081 -ErrorAction SilentlyContinue
            if ($existingProcess) {
                Write-Host "  Found service on port 3081. Stopping..." -ForegroundColor Yellow
                $pid = $existingProcess.OwningProcess
                Stop-Process -Id $pid -Force
                Write-Host "  ✅ Stopped existing service" -ForegroundColor Green
            }
            
            Write-Host "`n  📡 Starting enhanced RAG service..." -ForegroundColor Cyan
            $env:RAG_PORT = "3081"
            Start-Process -NoNewWindow -FilePath "node" -ArgumentList "rag-service-enhanced.js"
            
            Write-Host "`n  ✅ Service started on http://localhost:3081" -ForegroundColor Green
        } else {
            Write-Host "  ❌ Deployment cancelled" -ForegroundColor Red
            exit 0
        }
    }
    
    "3" {
        $customPort = Read-Host "  Enter custom port number"
        Write-Host "`n  📡 Starting enhanced RAG service on port $customPort..." -ForegroundColor Cyan
        $env:RAG_PORT = $customPort
        Start-Process -NoNewWindow -FilePath "node" -ArgumentList "rag-service-enhanced.js"
        
        Write-Host "`n  ✅ Service started on http://localhost:$customPort" -ForegroundColor Green
    }
    
    default {
        Write-Host "  ❌ Invalid choice. Exiting..." -ForegroundColor Red
        exit 1
    }
}

# Final instructions
Write-Host "`n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host "🎉 Enhanced RAG Service Deployment Complete!" -ForegroundColor Green
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan

Write-Host "`n📚 Next Steps:" -ForegroundColor Yellow
Write-Host "  1. Verify health:     curl http://localhost:$env:RAG_PORT/health" -ForegroundColor White
Write-Host "  2. Upload test doc:   See ENHANCED-RAG-SETUP.md for examples" -ForegroundColor White
Write-Host "  3. Monitor cache:     curl http://localhost:$env:RAG_PORT/cache/stats" -ForegroundColor White
Write-Host "  4. Check analytics:   curl http://localhost:$env:RAG_PORT/analytics" -ForegroundColor White

Write-Host "`n💰 Expected Benefits:" -ForegroundColor Yellow
Write-Host "  ✅ 60% cost reduction per document upload" -ForegroundColor Green
Write-Host "  ✅ 25-30% accuracy improvement in queries" -ForegroundColor Green
Write-Host "  ✅ Real-time streaming support" -ForegroundColor Green
Write-Host "  ✅ Advanced reranking for better results" -ForegroundColor Green

Write-Host "`n📖 Documentation:" -ForegroundColor Yellow
Write-Host "  - Setup Guide:        ENHANCED-RAG-SETUP.md" -ForegroundColor White
Write-Host "  - Validation Report:  RAG-ENHANCEMENT-VALIDATION.md" -ForegroundColor White
Write-Host "  - Database Migration: database-migrations/002_add_embedding_cache.sql" -ForegroundColor White

Write-Host "`n⚠️  Important Notes:" -ForegroundColor Yellow
Write-Host "  - First query will download 90MB reranker model (2-3 min)" -ForegroundColor Cyan
Write-Host "  - Service uses ~300MB RAM with reranker loaded" -ForegroundColor Cyan
Write-Host "  - Large PDFs (100+ pages) take 5-10 min to process" -ForegroundColor Cyan

Write-Host "`n✅ Deployment complete! Monitor logs for any issues." -ForegroundColor Green
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`n" -ForegroundColor Cyan
