#!/bin/bash
# Bash script to manage multi-university LibreChat deployment

COMPOSE_FILE="deploy-multi-university.yml"

show_help() {
    echo "🎓 LibreChat Multi-University Manager"
    echo ""
    echo "COMMANDS:"
    echo "  deploy                    - Deploy all university instances"
    echo "  status                    - Show status of all services"
    echo "  logs [university-id]      - Show logs for specific university"
    echo "  restart [university-id]   - Restart specific university services"
    echo "  stop [university-id]      - Stop specific university services"
    echo "  start [university-id]     - Start specific university services"
    echo "  add <id> <name> [domain]  - Add new university"
    echo "  remove <id>               - Remove university"
    echo "  list                      - List all universities"
    echo "  health                    - Check health of all services"
    echo "  backup [university-id]    - Backup university data"
    echo "  scale <university-id> <n> - Scale university to N instances"
    echo ""
    echo "EXAMPLES:"
    echo "  ./manage-multi.sh deploy"
    echo "  ./manage-multi.sh add oxford \"Oxford University\" oxford.yourdomain.com"
    echo "  ./manage-multi.sh logs harvard"
    echo "  ./manage-multi.sh restart mit"
    echo "  ./manage-multi.sh health"
}

deploy_all() {
    echo "🚀 Deploying Multi-University LibreChat..."
    
    # Check if .env file exists
    if [ ! -f ".env" ]; then
        if [ -f ".env.multi-university" ]; then
            echo "📄 Copying .env.multi-university to .env..."
            cp ".env.multi-university" ".env"
        else
            echo "❌ No .env file found. Please create one from .env.multi-university"
            exit 1
        fi
    fi
    
    # Start all services
    docker-compose -f $COMPOSE_FILE up -d
    
    echo "✅ Deployment complete!"
    echo ""
    echo "🌍 Available Universities:"
    echo "  • Harvard: http://harvard.localhost or http://localhost:3001"
    echo "  • MIT: http://mit.localhost or http://localhost:3002"
    echo "  • Stanford: http://stanford.localhost or http://localhost:3003"
    echo "  • Management: http://management.localhost or http://localhost:4000"
}

show_status() {
    echo "📊 Multi-University LibreChat Status:"
    docker-compose -f $COMPOSE_FILE ps
    
    echo ""
    echo "🔍 Port Status:"
    for port in 3001 3002 3003 4000 3011 3012 3013; do
        if nc -z localhost $port 2>/dev/null; then
            echo "  Port $port : ✅ OPEN"
        else
            echo "  Port $port : ❌ CLOSED"
        fi
    done
}

show_logs() {
    local university_id=$1
    
    if [ -z "$university_id" ]; then
        echo "❌ Please specify university ID"
        return 1
    fi
    
    echo "📋 Showing logs for $university_id..."
    docker-compose -f $COMPOSE_FILE logs -f --tail=100 "librechat-$university_id"
}

restart_university() {
    local university_id=$1
    
    if [ -z "$university_id" ]; then
        echo "❌ Please specify university ID"
        return 1
    fi
    
    echo "🔄 Restarting $university_id services..."
    local services=("librechat-$university_id" "$university_id-mongo" "$university_id-redis" "$university_id-rag")
    
    for service in "${services[@]}"; do
        echo "  Restarting $service..."
        docker-compose -f $COMPOSE_FILE restart "$service"
    done
    
    echo "✅ $university_id services restarted!"
}

stop_university() {
    local university_id=$1
    
    if [ -z "$university_id" ]; then
        echo "❌ Please specify university ID"
        return 1
    fi
    
    echo "⏹️ Stopping $university_id services..."
    local services=("librechat-$university_id" "$university_id-rag" "$university_id-redis" "$university_id-mongo")
    
    for service in "${services[@]}"; do
        echo "  Stopping $service..."
        docker-compose -f $COMPOSE_FILE stop "$service"
    done
    
    echo "✅ $university_id services stopped!"
}

start_university() {
    local university_id=$1
    
    if [ -z "$university_id" ]; then
        echo "❌ Please specify university ID"
        return 1
    fi
    
    echo "▶️ Starting $university_id services..."
    local services=("$university_id-mongo" "$university_id-redis" "$university_id-rag" "librechat-$university_id")
    
    for service in "${services[@]}"; do
        echo "  Starting $service..."
        docker-compose -f $COMPOSE_FILE start "$service"
    done
    
    echo "✅ $university_id services started!"
}

add_university() {
    local id=$1
    local name=$2
    local domain=$3
    
    if [ -z "$id" ] || [ -z "$name" ]; then
        echo "❌ Usage: add <id> <name> [domain]"
        return 1
    fi
    
    echo "➕ Adding university: $name ($id)..."
    node provision.js add "$id" "$name" "$domain"
}

remove_university() {
    local id=$1
    
    if [ -z "$id" ]; then
        echo "❌ Please specify university ID"
        return 1
    fi
    
    echo "🗑️ Removing university: $id..."
    node provision.js remove "$id"
}

list_universities() {
    echo "🎓 Configured Universities:"
    node provision.js list
}

check_health() {
    echo "🏥 Health Check Results:"
    echo ""
    
    local universities=("harvard" "mit" "stanford")
    declare -A ports=( ["harvard"]=3001 ["mit"]=3002 ["stanford"]=3003 )
    
    for uni in "${universities[@]}"; do
        local port=${ports[$uni]}
        echo "🎓 ${uni^^}"
        
        # Check API health
        if curl -s --max-time 5 "http://localhost:$port/api/health" >/dev/null 2>&1; then
            echo "  ✅ LibreChat API: Healthy"
        else
            echo "  ❌ LibreChat API: Unreachable"
        fi
        
        # Check containers
        local containers=("librechat-$uni" "$uni-mongo" "$uni-redis" "$uni-rag")
        for container in "${containers[@]}"; do
            if [ "$(docker inspect --format='{{.State.Status}}' "$container" 2>/dev/null)" = "running" ]; then
                echo "  ✅ $container : Running"
            else
                echo "  ❌ $container : Not running"
            fi
        done
        echo ""
    done
    
    # Check management API
    echo "🛠️ MANAGEMENT API"
    if curl -s --max-time 5 "http://localhost:4000/health" >/dev/null 2>&1; then
        echo "  ✅ Management API: Healthy"
    else
        echo "  ❌ Management API: Unreachable"
    fi
}

backup_university() {
    local university_id=$1
    
    if [ -z "$university_id" ]; then
        echo "❌ Please specify university ID"
        return 1
    fi
    
    local backup_dir="backups/$(date +%Y-%m-%d-%H-%M-%S)"
    mkdir -p "$backup_dir"
    
    echo "💾 Backing up $university_id to $backup_dir..."
    
    # Backup MongoDB
    echo "  📄 Backing up MongoDB..."
    docker exec "$university_id-mongo" mongodump --db "$university_id-librechat" --out /tmp/backup
    docker cp "$university_id-mongo:/tmp/backup" "$backup_dir/mongodb"
    
    # Backup uploads
    echo "  📁 Backing up uploads..."
    local volume_name=$(docker volume ls --format "{{.Name}}" | grep "$university_id-uploads")
    if [ -n "$volume_name" ]; then
        docker run --rm -v "$volume_name:/data" -v "$(pwd)/$backup_dir:/backup" alpine tar czf /backup/uploads.tar.gz -C /data .
    fi
    
    echo "✅ Backup complete: $backup_dir"
}

scale_university() {
    local university_id=$1
    local instances=$2
    
    if [ -z "$university_id" ] || [ -z "$instances" ]; then
        echo "❌ Usage: scale <university-id> <instances>"
        return 1
    fi
    
    echo "⚖️ Scaling $university_id to $instances instances..."
    docker-compose -f $COMPOSE_FILE up -d --scale "librechat-$university_id=$instances"
    
    echo "✅ $university_id scaled to $instances instances!"
}

# Main command handler
case "${1,,}" in
    "deploy")
        deploy_all
        ;;
    "status")
        show_status
        ;;
    "logs")
        show_logs "$2"
        ;;
    "restart")
        restart_university "$2"
        ;;
    "stop")
        stop_university "$2"
        ;;
    "start")
        start_university "$2"
        ;;
    "add")
        add_university "$2" "$3" "$4"
        ;;
    "remove")
        remove_university "$2"
        ;;
    "list")
        list_universities
        ;;
    "health")
        check_health
        ;;
    "backup")
        backup_university "$2"
        ;;
    "scale")
        scale_university "$2" "$3"
        ;;
    *)
        show_help
        ;;
esac