#!/bin/bash

# Function to display usage
show_usage() {
    echo "Usage: $0 [redis|mongo|both]"
    echo "  redis - Start Redis & RedisInsight containers only"
    echo "  mongo - Start MongoDB container only"
    echo "  both  - Start Redis, RedisInsight & MongoDB containers"
    exit 1
}

# Function to create Docker network
create_network() {
    echo "🌐 Creating Docker network..."
    
    if docker network ls --filter "name=cansat-network" --format "{{.Name}}" | grep -q "cansat-network"; then
        echo "Network cansat-network already exists."
    else
        docker network create cansat-network
        if [ $? -eq 0 ]; then
            echo "✅ Docker network created successfully!"
        else
            echo "❌ Failed to create Docker network"
            return 1
        fi
    fi
}

# Function to start Redis container
start_redis() {
    create_network

    echo "🚀 Starting Redis container..."

    if docker ps -a --filter "name=cansat-redis" --format "{{.Names}}" | grep -q "cansat-redis"; then
        echo "Container cansat-redis already exists. Starting it..."
        docker start cansat-redis
        # Ensure existing container is connected to the network
        docker network connect cansat-network cansat-redis 2>/dev/null || echo "Container already connected to network"
    else
        echo "Creating new Redis container..."
        docker run -d \
            --name cansat-redis \
            --network cansat-network \
            -p 6379:6379 \
            redis:latest
    fi

    if [ $? -eq 0 ]; then
        echo "✅ Redis started successfully!"
        echo "📍 Redis URL: redis://localhost:6379"
        # Wait a moment for Redis to be ready
        sleep 2
    else
        echo "❌ Failed to start Redis container"
        return 1
    fi

    echo ""
    echo "🧱 Starting RedisInsight GUI container..."

    if docker ps -a --filter "name=cansat-redisinsight" --format "{{.Names}}" | grep -q "cansat-redisinsight"; then
        echo "Container cansat-redisinsight already exists. Starting it..."
        docker start cansat-redisinsight
        # Ensure existing container is connected to the network
        docker network connect cansat-network cansat-redisinsight 2>/dev/null || echo "Container already connected to network"
    else
        echo "Creating new RedisInsight container..."
        docker run -d \
            --name cansat-redisinsight \
            --network cansat-network \
            -p 5540:5540 \
            redis/redisinsight:latest
    fi

    if [ $? -eq 0 ]; then
        echo "✅ RedisInsight started successfully!"
        echo "🌐 Open Redis GUI at: http://localhost:5540"
        echo "🧭 Connect RedisInsight using:"
        echo "   Host: cansat-redis"
        echo "   Port: 6379"
        echo "   (No username/password needed for default Redis)"
        echo ""
        echo "💡 If connection fails, try removing existing containers:"
        echo "   docker rm -f cansat-redis cansat-redisinsight"
        echo "   Then run this script again"
    else
        echo "❌ Failed to start RedisInsight container"
    fi
}

# Function to start MongoDB container
start_mongo() {
    create_network

    echo "🚀 Starting MongoDB container..."

    if docker ps -a --filter "name=cansat-mongo" --format "{{.Names}}" | grep -q "cansat-mongo"; then
        echo "Container cansat-mongo already exists. Starting it..."
        docker start cansat-mongo
        # Ensure existing container is connected to the network
        docker network connect cansat-network cansat-mongo 2>/dev/null || echo "Container already connected to network"
    else
        echo "Creating new MongoDB container..."
        docker run -d \
            --name cansat-mongo \
            --network cansat-network \
            -p 27017:27017 \
            -e MONGO_INITDB_ROOT_USERNAME=admin \
            -e MONGO_INITDB_ROOT_PASSWORD=password \
            mongo:latest
    fi

    if [ $? -eq 0 ]; then
        echo "✅ MongoDB started successfully!"
        echo "📍 MongoDB URL: mongodb://admin:password@localhost:27017"
    else
        echo "❌ Failed to start MongoDB container"
    fi
}

# Validate argument
if [ $# -eq 0 ]; then
    show_usage
fi

# Run selected services
case $1 in
    "redis")
        start_redis
        ;;
    "mongo")
        start_mongo
        ;;
    "both")
        start_redis
        echo ""
        start_mongo
        ;;
    *)
        echo "❌ Invalid option: $1"
        show_usage
        ;;
esac

echo ""
echo "🐳 Docker containers status:"
docker ps --filter "name=cansat-" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
