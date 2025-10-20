#!/usr/bin/env pwsh
# PowerShell script to manage multi-university LibreChat deployment

param(
    [Parameter(Position=0)]
    [string]$Command,
    
    [Parameter(Position=1)]
    [string]$UniversityId,
    
    [Parameter(Position=2)]
    [string]$UniversityName,
    
    [Parameter(Position=3)]
    [string]$Domain
)

$ComposeFile = "deploy-multi-university.yml"

function Show-Help {
    Write-Host "🎓 LibreChat Multi-University Manager" -ForegroundColor Green
    Write-Host ""
    Write-Host "COMMANDS:" -ForegroundColor Yellow
    Write-Host "  deploy                    - Deploy all university instances"
    Write-Host "  status                    - Show status of all services"
    Write-Host "  logs [university-id]      - Show logs for specific university"
    Write-Host "  restart [university-id]   - Restart specific university services"
    Write-Host "  stop [university-id]      - Stop specific university services"
    Write-Host "  start [university-id]     - Start specific university services"
    Write-Host "  add <id> <name> [domain]  - Add new university"
    Write-Host "  remove <id>               - Remove university"
    Write-Host "  list                      - List all universities"
    Write-Host "  health                    - Check health of all services"
    Write-Host "  backup [university-id]    - Backup university data"
    Write-Host "  restore [university-id]   - Restore university data"
    Write-Host ""
    Write-Host "EXAMPLES:" -ForegroundColor Cyan
    Write-Host "  .\manage-multi.ps1 deploy"
    Write-Host "  .\manage-multi.ps1 add oxford ""Oxford University"" oxford.yourdomain.com"
    Write-Host "  .\manage-multi.ps1 logs harvard"
    Write-Host "  .\manage-multi.ps1 restart mit"
    Write-Host "  .\manage-multi.ps1 health"
}

function Deploy-All {
    Write-Host "🚀 Deploying Multi-University LibreChat..." -ForegroundColor Green
    
    # Check if .env file exists
    if (!(Test-Path ".env")) {
        if (Test-Path ".env.multi-university") {
            Write-Host "📄 Copying .env.multi-university to .env..." -ForegroundColor Yellow
            Copy-Item ".env.multi-university" ".env"
        } else {
            Write-Host "❌ No .env file found. Please create one from .env.multi-university" -ForegroundColor Red
            exit 1
        }
    }
    
    # Start all services
    docker-compose -f $ComposeFile up -d
    
    Write-Host "✅ Deployment complete!" -ForegroundColor Green
    Write-Host ""
    Write-Host "🌍 Available Universities:" -ForegroundColor Cyan
    Write-Host "  • Harvard: http://harvard.localhost or http://localhost:3001"
    Write-Host "  • MIT: http://mit.localhost or http://localhost:3002"
    Write-Host "  • Stanford: http://stanford.localhost or http://localhost:3003"
    Write-Host "  • Management: http://management.localhost or http://localhost:4000"
}

function Show-Status {
    Write-Host "📊 Multi-University LibreChat Status:" -ForegroundColor Green
    docker-compose -f $ComposeFile ps
    
    Write-Host ""
    Write-Host "🔍 Port Status:" -ForegroundColor Yellow
    $ports = @(3001, 3002, 3003, 4000, 3011, 3012, 3013)
    foreach ($port in $ports) {
        $connection = Test-NetConnection -ComputerName localhost -Port $port -InformationLevel Quiet
        $status = if ($connection) { "✅ OPEN" } else { "❌ CLOSED" }
        Write-Host "  Port $port : $status"
    }
}

function Show-Logs {
    param([string]$UniversityId)
    
    if (-not $UniversityId) {
        Write-Host "❌ Please specify university ID" -ForegroundColor Red
        return
    }
    
    Write-Host "📋 Showing logs for $UniversityId..." -ForegroundColor Green
    docker-compose -f $ComposeFile logs -f --tail=100 "librechat-$UniversityId"
}

function Restart-University {
    param([string]$UniversityId)
    
    if (-not $UniversityId) {
        Write-Host "❌ Please specify university ID" -ForegroundColor Red
        return
    }
    
    Write-Host "🔄 Restarting $UniversityId services..." -ForegroundColor Yellow
    $services = @("librechat-$UniversityId", "$UniversityId-mongo", "$UniversityId-redis", "$UniversityId-rag")
    
    foreach ($service in $services) {
        Write-Host "  Restarting $service..."
        docker-compose -f $ComposeFile restart $service
    }
    
    Write-Host "✅ $UniversityId services restarted!" -ForegroundColor Green
}

function Stop-University {
    param([string]$UniversityId)
    
    if (-not $UniversityId) {
        Write-Host "❌ Please specify university ID" -ForegroundColor Red
        return
    }
    
    Write-Host "⏹️ Stopping $UniversityId services..." -ForegroundColor Yellow
    $services = @("librechat-$UniversityId", "$UniversityId-rag", "$UniversityId-redis", "$UniversityId-mongo")
    
    foreach ($service in $services) {
        Write-Host "  Stopping $service..."
        docker-compose -f $ComposeFile stop $service
    }
    
    Write-Host "✅ $UniversityId services stopped!" -ForegroundColor Green
}

function Start-University {
    param([string]$UniversityId)
    
    if (-not $UniversityId) {
        Write-Host "❌ Please specify university ID" -ForegroundColor Red
        return
    }
    
    Write-Host "▶️ Starting $UniversityId services..." -ForegroundColor Green
    $services = @("$UniversityId-mongo", "$UniversityId-redis", "$UniversityId-rag", "librechat-$UniversityId")
    
    foreach ($service in $services) {
        Write-Host "  Starting $service..."
        docker-compose -f $ComposeFile start $service
    }
    
    Write-Host "✅ $UniversityId services started!" -ForegroundColor Green
}

function Add-University {
    param([string]$Id, [string]$Name, [string]$Domain)
    
    if (-not $Id -or -not $Name) {
        Write-Host "❌ Usage: add <id> <name> [domain]" -ForegroundColor Red
        return
    }
    
    Write-Host "➕ Adding university: $Name ($Id)..." -ForegroundColor Green
    node provision.js add $Id $Name $Domain
}

function Remove-University {
    param([string]$Id)
    
    if (-not $Id) {
        Write-Host "❌ Please specify university ID" -ForegroundColor Red
        return
    }
    
    Write-Host "🗑️ Removing university: $Id..." -ForegroundColor Yellow
    node provision.js remove $Id
}

function List-Universities {
    Write-Host "🎓 Configured Universities:" -ForegroundColor Green
    node provision.js list
}

function Check-Health {
    Write-Host "🏥 Health Check Results:" -ForegroundColor Green
    Write-Host ""
    
    $universities = @("harvard", "mit", "stanford")
    $ports = @{
        "harvard" = 3001
        "mit" = 3002  
        "stanford" = 3003
    }
    
    foreach ($uni in $universities) {
        $port = $ports[$uni]
        Write-Host "🎓 $uni".ToUpper() -ForegroundColor Cyan
        
        try {
            $response = Invoke-WebRequest -Uri "http://localhost:$port/api/health" -TimeoutSec 5 -ErrorAction Stop
            if ($response.StatusCode -eq 200) {
                Write-Host "  ✅ LibreChat API: Healthy" -ForegroundColor Green
            } else {
                Write-Host "  ⚠️ LibreChat API: Unhealthy (Status: $($response.StatusCode))" -ForegroundColor Yellow
            }
        } catch {
            Write-Host "  ❌ LibreChat API: Unreachable" -ForegroundColor Red
        }
        
        # Check containers
        $containers = @("librechat-$uni", "$uni-mongo", "$uni-redis", "$uni-rag")
        foreach ($container in $containers) {
            $status = docker inspect --format='{{.State.Status}}' $container 2>$null
            if ($status -eq "running") {
                Write-Host "  ✅ $container : Running" -ForegroundColor Green
            } else {
                Write-Host "  ❌ $container : $status" -ForegroundColor Red
            }
        }
        Write-Host ""
    }
    
    # Check management API
    Write-Host "🛠️ MANAGEMENT API" -ForegroundColor Cyan
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:4000/health" -TimeoutSec 5 -ErrorAction Stop
        if ($response.StatusCode -eq 200) {
            Write-Host "  ✅ Management API: Healthy" -ForegroundColor Green
        }
    } catch {
        Write-Host "  ❌ Management API: Unreachable" -ForegroundColor Red
    }
}

function Backup-University {
    param([string]$UniversityId)
    
    if (-not $UniversityId) {
        Write-Host "❌ Please specify university ID" -ForegroundColor Red
        return
    }
    
    $backupDir = "backups\$(Get-Date -Format 'yyyy-MM-dd-HH-mm-ss')"
    New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
    
    Write-Host "💾 Backing up $UniversityId to $backupDir..." -ForegroundColor Yellow
    
    # Backup MongoDB
    Write-Host "  📄 Backing up MongoDB..."
    docker exec "$UniversityId-mongo" mongodump --db "$UniversityId-librechat" --out /tmp/backup
    docker cp "$UniversityId-mongo:/tmp/backup" "$backupDir\mongodb"
    
    # Backup uploads
    Write-Host "  📁 Backing up uploads..."
    $volumeName = docker volume ls --format "{{.Name}}" | Select-String "$UniversityId-uploads"
    if ($volumeName) {
        docker run --rm -v "$volumeName":/data -v "$(pwd)\$backupDir":/backup alpine tar czf /backup/uploads.tar.gz -C /data .
    }
    
    Write-Host "✅ Backup complete: $backupDir" -ForegroundColor Green
}

# Main command handler
switch ($Command.ToLower()) {
    "deploy" { Deploy-All }
    "status" { Show-Status }
    "logs" { Show-Logs $UniversityId }
    "restart" { Restart-University $UniversityId }
    "stop" { Stop-University $UniversityId }
    "start" { Start-University $UniversityId }
    "add" { Add-University $UniversityId $UniversityName $Domain }
    "remove" { Remove-University $UniversityId }
    "list" { List-Universities }
    "health" { Check-Health }
    "backup" { Backup-University $UniversityId }
    default { Show-Help }
}