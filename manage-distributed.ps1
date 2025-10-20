# LibreChat Distributed System Management Script (PowerShell)
param(
    [Parameter(Position=0)]
    [ValidateSet("deploy", "stop", "restart", "status", "health", "logs", "scale", "backup", "help")]
    [string]$Command = "help",
    
    [Parameter(Position=1)]
    [string]$ServiceOrCount = ""
)

# Configuration
$ComposeFile = "deploy-distributed.yml"
$EnvFile = ".env.distributed"
$ProjectName = "librechat-distributed"

# Functions
function Write-Header {
    Write-Host "============================================" -ForegroundColor Blue
    Write-Host "  LibreChat Distributed System Manager" -ForegroundColor Blue
    Write-Host "============================================" -ForegroundColor Blue
}

function Write-Status {
    param([string]$Message)
    Write-Host "[INFO] $Message" -ForegroundColor Green
}

function Write-Warning {
    param([string]$Message)
    Write-Host "[WARN] $Message" -ForegroundColor Yellow
}

function Write-Error {
    param([string]$Message)
    Write-Host "[ERROR] $Message" -ForegroundColor Red
}

function Test-Prerequisites {
    Write-Status "Checking prerequisites..."
    
    # Check if Docker is installed and running
    try {
        $dockerVersion = docker --version 2>$null
        if (-not $dockerVersion) {
            throw "Docker not found"
        }
    } catch {
        Write-Error "Docker is not installed. Please install Docker Desktop first."
        exit 1
    }
    
    try {
        docker info *>$null
        if ($LASTEXITCODE -ne 0) {
            throw "Docker not running"
        }
    } catch {
        Write-Error "Docker is not running. Please start Docker Desktop first."
        exit 1
    }
    
    # Check if Docker Compose is available
    try {
        $composeVersion = docker-compose --version 2>$null
        if (-not $composeVersion) {
            docker compose version *>$null
            if ($LASTEXITCODE -ne 0) {
                throw "Docker Compose not available"
            }
        }
    } catch {
        Write-Error "Docker Compose is not available. Please install Docker Compose."
        exit 1
    }
    
    # Check if configuration files exist
    if (-not (Test-Path $ComposeFile)) {
        Write-Error "Docker Compose file '$ComposeFile' not found."
        exit 1
    }
    
    if (-not (Test-Path $EnvFile)) {
        Write-Warning "Environment file '$EnvFile' not found. Please create it manually."
        Write-Host "You can copy from .env.distributed.template if available."
        exit 1
    }
    
    Write-Status "Prerequisites check completed successfully."
}

function Deploy-System {
    Write-Status "Deploying LibreChat Distributed System..."
    
    # Copy environment file
    Copy-Item $EnvFile ".env" -Force
    
    # Pull latest images
    Write-Status "Pulling latest Docker images..."
    docker-compose -f $ComposeFile -p $ProjectName pull
    
    # Build custom services
    Write-Status "Building custom RAG service..."
    docker-compose -f $ComposeFile -p $ProjectName build custom-rag-service
    
    # Start services
    Write-Status "Starting distributed system..."
    docker-compose -f $ComposeFile -p $ProjectName up -d
    
    Write-Status "Waiting for services to be ready..."
    Start-Sleep -Seconds 30
    
    # Health check
    Test-Health
    
    Write-Status "LibreChat Distributed System deployed successfully!"
    Show-AccessInfo
}

function Scale-Instances {
    param([int]$Instances = 2)
    Write-Status "Scaling LibreChat API instances to $Instances..."
    
    # Note: Docker Compose scaling in PowerShell
    # This is a simplified version - you may need to adjust based on your specific scaling needs
    docker-compose -f $ComposeFile -p $ProjectName up -d --scale librechat-api-1=1 --scale librechat-api-2=$($Instances-1)
    
    Write-Status "Scaled to $Instances API instances."
    Show-Status
}

function Test-Health {
    Write-Status "Checking system health..."
    
    $services = @(
        @{Url = "http://localhost:80/health"; Name = "Load Balancer"},
        @{Url = "http://localhost:3081/health"; Name = "API Instance 1"},
        @{Url = "http://localhost:3082/health"; Name = "API Instance 2"},
        @{Url = "http://localhost:3083/health"; Name = "RAG Service"},
        @{Url = "http://localhost:8080"; Name = "Health Monitor"}
    )
    
    foreach ($service in $services) {
        try {
            $response = Invoke-WebRequest -Uri $service.Url -TimeoutSec 10 -UseBasicParsing
            if ($response.StatusCode -eq 200) {
                Write-Status "$($service.Name): ✅ Healthy"
            } else {
                Write-Warning "$($service.Name): ❌ Unhealthy (Status: $($response.StatusCode))"
            }
        } catch {
            Write-Warning "$($service.Name): ❌ Unhealthy (Connection failed)"
        }
    }
}

function Show-Status {
    Write-Status "System Status:"
    docker-compose -f $ComposeFile -p $ProjectName ps
}

function Show-Logs {
    param([string]$Service = "")
    if ($Service) {
        Write-Status "Showing logs for $Service..."
        docker-compose -f $ComposeFile -p $ProjectName logs -f --tail=100 $Service
    } else {
        Write-Status "Showing logs for all services..."
        docker-compose -f $ComposeFile -p $ProjectName logs -f --tail=50
    }
}

function Stop-System {
    Write-Status "Stopping LibreChat Distributed System..."
    docker-compose -f $ComposeFile -p $ProjectName down
    Write-Status "System stopped."
}

function Restart-System {
    Write-Status "Restarting LibreChat Distributed System..."
    Stop-System
    Deploy-System
}

function Backup-Data {
    $backupDir = "backup-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
    Write-Status "Creating backup in $backupDir..."
    
    New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
    
    # Backup MongoDB
    docker exec librechat-mongodb mongodump --authenticationDatabase admin -u admin -p securepassword --out /tmp/backup
    docker cp "librechat-mongodb:/tmp/backup" "$backupDir/mongodb"
    
    # Backup volumes
    docker run --rm -v "librechat-distributed_mongodb-data:/data" -v "${PWD}/${backupDir}:/backup" busybox tar czf /backup/mongodb-data.tar.gz -C /data .
    docker run --rm -v "librechat-distributed_meilisearch-data:/data" -v "${PWD}/${backupDir}:/backup" busybox tar czf /backup/meilisearch-data.tar.gz -C /data .
    docker run --rm -v "librechat-distributed_redis-data:/data" -v "${PWD}/${backupDir}:/backup" busybox tar czf /backup/redis-data.tar.gz -C /data .
    
    Write-Status "Backup completed in $backupDir"
}

function Show-AccessInfo {
    Write-Header
    Write-Host "🚀 LibreChat Distributed System is running!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Access URLs:" -ForegroundColor Blue
    Write-Host "  Main Application:     http://localhost:80" -ForegroundColor Yellow
    Write-Host "  Health Monitor:       http://localhost:8080" -ForegroundColor Yellow
    Write-Host "  Load Balancer Status: http://localhost:80/nginx-status" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Direct Instance Access:" -ForegroundColor Blue
    Write-Host "  API Instance 1:       http://localhost:3081" -ForegroundColor Yellow
    Write-Host "  API Instance 2:       http://localhost:3082" -ForegroundColor Yellow
    Write-Host "  RAG Service:          http://localhost:3083" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Database Access:" -ForegroundColor Blue
    Write-Host "  MongoDB:              mongodb://localhost:27017" -ForegroundColor Yellow
    Write-Host "  Redis:                redis://localhost:6379" -ForegroundColor Yellow
    Write-Host "  MeiliSearch:          http://localhost:7700" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Use './manage-distributed.ps1 status' to check system health" -ForegroundColor Magenta
    Write-Header
}

function Show-Help {
    Write-Header
    Write-Host "Usage: .\manage-distributed.ps1 [COMMAND] [OPTION]"
    Write-Host ""
    Write-Host "Commands:"
    Write-Host "  deploy        Deploy the distributed system"
    Write-Host "  stop          Stop all services"  
    Write-Host "  restart       Restart the entire system"
    Write-Host "  status        Show service status"
    Write-Host "  health        Check system health"
    Write-Host "  logs [service] Show logs (optional: specific service)"
    Write-Host "  scale [n]     Scale API instances (default: 2)"
    Write-Host "  backup        Create system backup"
    Write-Host "  help          Show this help message"
    Write-Host ""
    Write-Host "Examples:"
    Write-Host "  .\manage-distributed.ps1 deploy                    # Deploy the system"
    Write-Host "  .\manage-distributed.ps1 scale 4                   # Scale to 4 API instances"
    Write-Host "  .\manage-distributed.ps1 logs custom-rag-service   # Show RAG service logs"
    Write-Host "  .\manage-distributed.ps1 health                    # Check all services"
}

# Main script logic
switch ($Command) {
    "deploy" {
        Write-Header
        Test-Prerequisites
        Deploy-System
    }
    "stop" {
        Write-Header
        Stop-System
    }
    "restart" {
        Write-Header
        Restart-System
    }
    "status" {
        Write-Header
        Show-Status
    }
    "health" {
        Write-Header
        Test-Health
    }
    "logs" {
        Write-Header
        Show-Logs $ServiceOrCount
    }
    "scale" {
        Write-Header
        $instances = if ($ServiceOrCount) { [int]$ServiceOrCount } else { 2 }
        Scale-Instances $instances
    }
    "backup" {
        Write-Header
        Backup-Data
    }
    "help" {
        Show-Help
    }
    default {
        Write-Error "Unknown command: $Command"
        Show-Help
        exit 1
    }
}