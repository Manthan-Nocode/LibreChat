#!/bin/bash
# LibreChat Distributed System Management Script

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
NC='\033[0m' # No Color

# Configuration
COMPOSE_FILE="deploy-distributed.yml"
ENV_FILE=".env.distributed"
PROJECT_NAME="librechat-distributed"

# Functions
print_header() {
    echo -e "${BLUE}============================================${NC}"
    echo -e "${BLUE}  LibreChat Distributed System Manager${NC}"
    echo -e "${BLUE}============================================${NC}"
}

print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

check_prerequisites() {
    print_status "Checking prerequisites..."
    
    # Check if Docker is installed and running
    if ! command -v docker &> /dev/null; then
        print_error "Docker is not installed. Please install Docker first."
        exit 1
    fi
    
    if ! docker info &> /dev/null; then
        print_error "Docker is not running. Please start Docker first."
        exit 1
    fi
    
    # Check if Docker Compose is available
    if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
        print_error "Docker Compose is not available. Please install Docker Compose."
        exit 1
    fi
    
    # Check if configuration files exist
    if [[ ! -f "$COMPOSE_FILE" ]]; then
        print_error "Docker Compose file '$COMPOSE_FILE' not found."
        exit 1
    fi
    
    if [[ ! -f "$ENV_FILE" ]]; then
        print_warning "Environment file '$ENV_FILE' not found. Creating from template..."
        cp .env.distributed.template "$ENV_FILE" 2>/dev/null || {
            print_error "Could not create environment file. Please create '$ENV_FILE' manually."
            exit 1
        }
    fi
    
    print_status "Prerequisites check completed successfully."
}

deploy_system() {
    print_status "Deploying LibreChat Distributed System..."
    
    # Copy environment file
    cp "$ENV_FILE" .env
    
    # Pull latest images
    print_status "Pulling latest Docker images..."
    docker-compose -f "$COMPOSE_FILE" -p "$PROJECT_NAME" pull
    
    # Build custom services
    print_status "Building custom RAG service..."
    docker-compose -f "$COMPOSE_FILE" -p "$PROJECT_NAME" build custom-rag-service
    
    # Start services
    print_status "Starting distributed system..."
    docker-compose -f "$COMPOSE_FILE" -p "$PROJECT_NAME" up -d
    
    print_status "Waiting for services to be ready..."
    sleep 30
    
    # Health check
    check_health
    
    print_status "LibreChat Distributed System deployed successfully!"
    show_access_info
}

scale_instances() {
    local instances=${1:-2}
    print_status "Scaling LibreChat API instances to $instances..."
    
    # Scale API instances
    docker-compose -f "$COMPOSE_FILE" -p "$PROJECT_NAME" up -d --scale librechat-api-1=1 --scale librechat-api-2=$((instances-1))
    
    print_status "Scaled to $instances API instances."
    show_status
}

check_health() {
    print_status "Checking system health..."
    
    local services=(
        "http://localhost:80/health:Load Balancer"
        "http://localhost:3081/health:API Instance 1" 
        "http://localhost:3082/health:API Instance 2"
        "http://localhost:3083/health:RAG Service"
        "http://localhost:8080:Health Monitor"
    )
    
    for service in "${services[@]}"; do
        local url=$(echo $service | cut -d: -f1,2)
        local name=$(echo $service | cut -d: -f3)
        
        if curl -f -s "$url" > /dev/null 2>&1; then
            print_status "$name: ✅ Healthy"
        else
            print_warning "$name: ❌ Unhealthy"
        fi
    done
}

show_status() {
    print_status "System Status:"
    docker-compose -f "$COMPOSE_FILE" -p "$PROJECT_NAME" ps
}

show_logs() {
    local service=${1:-""}
    if [[ -n "$service" ]]; then
        print_status "Showing logs for $service..."
        docker-compose -f "$COMPOSE_FILE" -p "$PROJECT_NAME" logs -f --tail=100 "$service"
    else
        print_status "Showing logs for all services..."
        docker-compose -f "$COMPOSE_FILE" -p "$PROJECT_NAME" logs -f --tail=50
    fi
}

stop_system() {
    print_status "Stopping LibreChat Distributed System..."
    docker-compose -f "$COMPOSE_FILE" -p "$PROJECT_NAME" down
    print_status "System stopped."
}

restart_system() {
    print_status "Restarting LibreChat Distributed System..."
    stop_system
    deploy_system
}

backup_data() {
    local backup_dir="backup-$(date +%Y%m%d-%H%M%S)"
    print_status "Creating backup in $backup_dir..."
    
    mkdir -p "$backup_dir"
    
    # Backup MongoDB
    docker exec librechat-mongodb mongodump --authenticationDatabase admin -u admin -p securepassword --out /tmp/backup
    docker cp librechat-mongodb:/tmp/backup "$backup_dir/mongodb"
    
    # Backup volumes
    docker run --rm -v librechat-distributed_mongodb-data:/data -v $(pwd)/$backup_dir:/backup busybox tar czf /backup/mongodb-data.tar.gz -C /data .
    docker run --rm -v librechat-distributed_meilisearch-data:/data -v $(pwd)/$backup_dir:/backup busybox tar czf /backup/meilisearch-data.tar.gz -C /data .
    docker run --rm -v librechat-distributed_redis-data:/data -v $(pwd)/$backup_dir:/backup busybox tar czf /backup/redis-data.tar.gz -C /data .
    
    print_status "Backup completed in $backup_dir"
}

show_access_info() {
    print_header
    echo -e "${GREEN}🚀 LibreChat Distributed System is running!${NC}"
    echo ""
    echo -e "${BLUE}Access URLs:${NC}"
    echo -e "  Main Application:     ${YELLOW}http://localhost:80${NC}"
    echo -e "  Health Monitor:       ${YELLOW}http://localhost:8080${NC}"
    echo -e "  Load Balancer Status: ${YELLOW}http://localhost:80/nginx-status${NC}"
    echo ""
    echo -e "${BLUE}Direct Instance Access:${NC}"
    echo -e "  API Instance 1:       ${YELLOW}http://localhost:3081${NC}"
    echo -e "  API Instance 2:       ${YELLOW}http://localhost:3082${NC}"
    echo -e "  RAG Service:          ${YELLOW}http://localhost:3083${NC}"
    echo ""
    echo -e "${BLUE}Database Access:${NC}"
    echo -e "  MongoDB:              ${YELLOW}mongodb://localhost:27017${NC}"
    echo -e "  Redis:                ${YELLOW}redis://localhost:6379${NC}"
    echo -e "  MeiliSearch:          ${YELLOW}http://localhost:7700${NC}"
    echo ""
    echo -e "${PURPLE}Use './manage-distributed.sh status' to check system health${NC}"
    print_header
}

show_help() {
    print_header
    echo "Usage: $0 [COMMAND]"
    echo ""
    echo "Commands:"
    echo "  deploy        Deploy the distributed system"
    echo "  stop          Stop all services"  
    echo "  restart       Restart the entire system"
    echo "  status        Show service status"
    echo "  health        Check system health"
    echo "  logs [service] Show logs (optional: specific service)"
    echo "  scale [n]     Scale API instances (default: 2)"
    echo "  backup        Create system backup"
    echo "  help          Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0 deploy                    # Deploy the system"
    echo "  $0 scale 4                   # Scale to 4 API instances"
    echo "  $0 logs custom-rag-service   # Show RAG service logs"
    echo "  $0 health                    # Check all services"
}

# Main script logic
case "${1:-help}" in
    "deploy")
        print_header
        check_prerequisites
        deploy_system
        ;;
    "stop")
        print_header  
        stop_system
        ;;
    "restart")
        print_header
        restart_system
        ;;
    "status")
        print_header
        show_status
        ;;
    "health")
        print_header
        check_health
        ;;
    "logs")
        print_header
        show_logs "$2"
        ;;
    "scale")
        print_header
        scale_instances "$2"
        ;;
    "backup")
        print_header
        backup_data
        ;;
    "help"|"--help"|"-h")
        show_help
        ;;
    *)
        print_error "Unknown command: $1"
        show_help
        exit 1
        ;;
esac