#!/usr/bin/env pwsh
# PowerShell script to manage multi-enterprise LibreChat SaaS deployment

param(
    [Parameter(Position=0)]
    [string]$Command,
    
    [Parameter(Position=1)]
    [string]$ClientId,
    
    [Parameter(Position=2)]
    [string]$ClientName,
    
    [Parameter(Position=3)]
    [string]$Domain
)

$ComposeFile = "deploy-multi-enterprise.yml"

function Show-Help {
    Write-Host "🏢 LibreChat Multi-Enterprise SaaS Manager" -ForegroundColor Green
    Write-Host ""
    Write-Host "COMMANDS:" -ForegroundColor Yellow
    Write-Host "  deploy                    - Deploy all enterprise client instances"
    Write-Host "  status                    - Show status of all services"
    Write-Host "  logs [client-id]          - Show logs for specific client"
    Write-Host "  restart [client-id]       - Restart specific client services"
    Write-Host "  stop [client-id]          - Stop specific client services"
    Write-Host "  start [client-id]         - Start specific client services"
    Write-Host "  add <id> <name> [domain]  - Add new enterprise client"
    Write-Host "  remove <id>               - Remove enterprise client"
    Write-Host "  list                      - List all enterprise clients"
    Write-Host "  health                    - Check health of all services"
    Write-Host "  backup [client-id]        - Backup client data"
    Write-Host "  restore [client-id]       - Restore client data"
    Write-Host ""
    Write-Host "EXAMPLES:" -ForegroundColor Cyan
    Write-Host "  .\manage-enterprise.ps1 deploy"
    Write-Host "  .\manage-enterprise.ps1 add accenture ""Accenture"" accenture.yourplatform.com"
    Write-Host "  .\manage-enterprise.ps1 logs deloitte"
    Write-Host "  .\manage-enterprise.ps1 restart mckinsey"
    Write-Host "  .\manage-enterprise.ps1 health"
}

function Deploy-All {
    Write-Host "🚀 Deploying Multi-Enterprise LibreChat SaaS..." -ForegroundColor Green
    
    # Check if .env file exists
    if (!(Test-Path ".env")) {
        if (Test-Path ".env.enterprise") {
            Write-Host "📄 Copying .env.enterprise to .env..." -ForegroundColor Yellow
            Copy-Item ".env.enterprise" ".env"
        } else {
            Write-Host "❌ No .env file found. Please create one from .env.enterprise" -ForegroundColor Red
            exit 1
        }
    }
    
    # Build RAG service first
    Write-Host "🔨 Building custom RAG service..." -ForegroundColor Cyan
    docker-compose -f $ComposeFile build
    
    # Start all services
    Write-Host "🚀 Starting all enterprise client instances..." -ForegroundColor Cyan
    docker-compose -f $ComposeFile up -d
    
    Write-Host ""
    Write-Host "✅ Deployment complete!" -ForegroundColor Green
    Write-Host ""
    Write-Host "🌍 Available Enterprise Clients:" -ForegroundColor Cyan
    Write-Host "  • Deloitte: http://deloitte.localhost or http://localhost:3001"
    Write-Host "  • McKinsey: http://mckinsey.localhost or http://localhost:3002"
    Write-Host "  • Bain: http://bain.localhost or http://localhost:3003"
    Write-Host "  • Management API: http://management.localhost or http://localhost:4000"
    Write-Host ""
    Write-Host "📊 Direct RAG Service Access:" -ForegroundColor Magenta
    Write-Host "  • Deloitte RAG: http://localhost:3011/health"
    Write-Host "  • McKinsey RAG: http://localhost:3012/health"
    Write-Host "  • Bain RAG: http://localhost:3013/health"
}

function Show-Status {
    Write-Host "📊 Multi-Enterprise LibreChat SaaS Status:" -ForegroundColor Green
    docker-compose -f $ComposeFile ps
    
    Write-Host ""
    Write-Host "🔍 Port Status:" -ForegroundColor Yellow
    $ports = @(3001, 3002, 3003, 4000, 3011, 3012, 3013, 80, 443)
    foreach ($port in $ports) {
        $connection = Test-NetConnection -ComputerName localhost -Port $port -InformationLevel Quiet -WarningAction SilentlyContinue
        $status = if ($connection) { "✅ OPEN" } else { "❌ CLOSED" }
        $service = switch ($port) {
            3001 { "Deloitte API" }
            3002 { "McKinsey API" }
            3003 { "Bain API" }
            4000 { "Management API" }
            3011 { "Deloitte RAG" }
            3012 { "McKinsey RAG" }
            3013 { "Bain RAG" }
            80 { "HTTP Proxy" }
            443 { "HTTPS Proxy" }
        }
        Write-Host "  Port $port ($service): $status"
    }
}

function Show-Logs {
    param([string]$ClientId)
    
    if ($ClientId) {
        Write-Host "📜 Showing logs for $ClientId..." -ForegroundColor Cyan
        docker-compose -f $ComposeFile logs -f --tail=100 "librechat-$ClientId"
    } else {
        Write-Host "📜 Showing logs for all services..." -ForegroundColor Cyan
        docker-compose -f $ComposeFile logs -f --tail=50
    }
}

function Restart-Client {
    param([string]$ClientId)
    
    if ($ClientId) {
        Write-Host "🔄 Restarting $ClientId services..." -ForegroundColor Yellow
        docker-compose -f $ComposeFile restart "librechat-$ClientId" "$ClientId-mongo" "$ClientId-redis" "$ClientId-rag"
        Write-Host "✅ $ClientId services restarted" -ForegroundColor Green
    } else {
        Write-Host "🔄 Restarting all services..." -ForegroundColor Yellow
        docker-compose -f $ComposeFile restart
        Write-Host "✅ All services restarted" -ForegroundColor Green
    }
}

function Stop-Client {
    param([string]$ClientId)
    
    if ($ClientId) {
        Write-Host "⏸️ Stopping $ClientId services..." -ForegroundColor Yellow
        docker-compose -f $ComposeFile stop "librechat-$ClientId" "$ClientId-mongo" "$ClientId-redis" "$ClientId-rag"
        Write-Host "✅ $ClientId services stopped" -ForegroundColor Green
    } else {
        Write-Host "⏸️ Stopping all services..." -ForegroundColor Yellow
        docker-compose -f $ComposeFile stop
        Write-Host "✅ All services stopped" -ForegroundColor Green
    }
}

function Start-Client {
    param([string]$ClientId)
    
    if ($ClientId) {
        Write-Host "▶️ Starting $ClientId services..." -ForegroundColor Yellow
        docker-compose -f $ComposeFile start "librechat-$ClientId" "$ClientId-mongo" "$ClientId-redis" "$ClientId-rag"
        Write-Host "✅ $ClientId services started" -ForegroundColor Green
    } else {
        Write-Host "▶️ Starting all services..." -ForegroundColor Yellow
        docker-compose -f $ComposeFile start
        Write-Host "✅ All services started" -ForegroundColor Green
    }
}

function Test-Health {
    Write-Host "🏥 Checking health of all enterprise clients..." -ForegroundColor Cyan
    Write-Host ""
    
    $clients = @(
        @{Id="deloitte"; Port=3001; RagPort=3011},
        @{Id="mckinsey"; Port=3002; RagPort=3012},
        @{Id="bain"; Port=3003; RagPort=3013}
    )
    
    foreach ($client in $clients) {
        Write-Host "📊 $($client.Id.ToUpper()):" -ForegroundColor Yellow
        
        # Check API health
        try {
            $response = Invoke-WebRequest -Uri "http://localhost:$($client.Port)/health" -TimeoutSec 5 -UseBasicParsing -ErrorAction SilentlyContinue
            if ($response.StatusCode -eq 200) {
                Write-Host "  ✅ API: Healthy (Port $($client.Port))" -ForegroundColor Green
            }
        } catch {
            Write-Host "  ❌ API: Unhealthy or unreachable" -ForegroundColor Red
        }
        
        # Check RAG health
        try {
            $response = Invoke-WebRequest -Uri "http://localhost:$($client.RagPort)/health" -TimeoutSec 5 -UseBasicParsing -ErrorAction SilentlyContinue
            if ($response.StatusCode -eq 200) {
                Write-Host "  ✅ RAG Service: Healthy (Port $($client.RagPort))" -ForegroundColor Green
            }
        } catch {
            Write-Host "  ❌ RAG Service: Unhealthy or unreachable" -ForegroundColor Red
        }
        
        Write-Host ""
    }
    
    # Check Management API
    Write-Host "📊 MANAGEMENT API:" -ForegroundColor Yellow
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:4000/health" -TimeoutSec 5 -UseBasicParsing -ErrorAction SilentlyContinue
        if ($response.StatusCode -eq 200) {
            Write-Host "  ✅ Management API: Healthy (Port 4000)" -ForegroundColor Green
        }
    } catch {
        Write-Host "  ❌ Management API: Unhealthy or unreachable" -ForegroundColor Red
    }
}

function Backup-ClientData {
    param([string]$ClientId)
    
    $backupDir = "backup-$ClientId-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
    Write-Host "💾 Creating backup for $ClientId in $backupDir..." -ForegroundColor Cyan
    
    New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
    
    # Backup MongoDB
    Write-Host "  📦 Backing up MongoDB..." -ForegroundColor Yellow
    docker exec "$ClientId-mongo" mongodump --authenticationDatabase admin -u admin -p securepassword --db "$ClientId-librechat" --out /tmp/backup
    docker cp "$ClientId-mongo:/tmp/backup" "$backupDir/mongodb"
    
    # Backup volumes
    Write-Host "  📦 Backing up volumes..." -ForegroundColor Yellow
    docker run --rm -v "librechat-enterprise_$ClientId-db:/data" -v "${PWD}/${backupDir}:/backup" busybox tar czf "/backup/$ClientId-db.tar.gz" -C /data .
    docker run --rm -v "librechat-enterprise_$ClientId-redis:/data" -v "${PWD}/${backupDir}:/backup" busybox tar czf "/backup/$ClientId-redis.tar.gz" -C /data .
    docker run --rm -v "librechat-enterprise_$ClientId-uploads:/data" -v "${PWD}/${backupDir}:/backup" busybox tar czf "/backup/$ClientId-uploads.tar.gz" -C /data .
    
    Write-Host "✅ Backup completed: $backupDir" -ForegroundColor Green
}

function List-Clients {
    Write-Host "🏢 Configured Enterprise Clients:" -ForegroundColor Green
    Write-Host ""
    Write-Host "  1. Deloitte Consulting" -ForegroundColor Cyan
    Write-Host "     ID: deloitte"
    Write-Host "     Domain: deloitte.yourplatform.com"
    Write-Host "     Ports: API=3001, RAG=3011"
    Write-Host ""
    Write-Host "  2. McKinsey & Company" -ForegroundColor Cyan
    Write-Host "     ID: mckinsey"
    Write-Host "     Domain: mckinsey.yourplatform.com"
    Write-Host "     Ports: API=3002, RAG=3012"
    Write-Host ""
    Write-Host "  3. Bain & Company" -ForegroundColor Cyan
    Write-Host "     ID: bain"
    Write-Host "     Domain: bain.yourplatform.com"
    Write-Host "     Ports: API=3003, RAG=3013"
    Write-Host ""
}

function Add-NewClient {
    param(
        [string]$ClientId,
        [string]$ClientName,
        [string]$Domain
    )
    
    Write-Host "➕ Adding new enterprise client: $ClientName" -ForegroundColor Green
    Write-Host "⚠️ Manual configuration required!" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Steps to add $ClientName:" -ForegroundColor Cyan
    Write-Host "1. Edit deploy-multi-enterprise.yml"
    Write-Host "2. Copy a client block (e.g., Deloitte)"
    Write-Host "3. Replace 'deloitte' with '$ClientId'"
    Write-Host "4. Replace 'Deloitte Consulting' with '$ClientName'"
    Write-Host "5. Assign new ports (next available: 3004, 3014)"
    Write-Host "6. Run: .\manage-enterprise.ps1 deploy"
}

# Main command handler
switch ($Command.ToLower()) {
    "deploy" {
        Deploy-All
    }
    "status" {
        Show-Status
    }
    "logs" {
        Show-Logs $ClientId
    }
    "restart" {
        Restart-Client $ClientId
    }
    "stop" {
        Stop-Client $ClientId
    }
    "start" {
        Start-Client $ClientId
    }
    "health" {
        Test-Health
    }
    "backup" {
        if ($ClientId) {
            Backup-ClientData $ClientId
        } else {
            Write-Host "❌ Please specify client ID for backup" -ForegroundColor Red
            Write-Host "Example: .\manage-enterprise.ps1 backup deloitte"
        }
    }
    "list" {
        List-Clients
    }
    "add" {
        if ($ClientId -and $ClientName) {
            Add-NewClient $ClientId $ClientName $Domain
        } else {
            Write-Host "❌ Please specify client ID and name" -ForegroundColor Red
            Write-Host "Example: .\manage-enterprise.ps1 add accenture ""Accenture"" accenture.yourplatform.com"
        }
    }
    "help" {
        Show-Help
    }
    default {
        Show-Help
    }
}
