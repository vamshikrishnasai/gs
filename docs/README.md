# CANSAT Ground Station Documentation

Welcome to the comprehensive documentation for the CANSAT Ground Station system. This documentation covers all components, APIs, configuration, and deployment procedures.

## 📚 Documentation Index

### Core Components
- **[Serial Gateway](./serial-gateway.md)** - Robust serial data reader and JSON parser
- **[Backend API](./backend-api.md)** - FastAPI server with WebSocket and REST endpoints
- **[Frontend Dashboard](./frontend-dashboard.md)** - Next.js web interface with real-time visualization
- **[Configuration](./configuration.md)** - Redis and MongoDB configuration management

### Data Flow & Processing
- **[Data Models](./data-models.md)** - Pydantic schemas and validation rules
- **[Telemetry Processing](./telemetry-processing.md)** - Data validation, preprocessing, and recovery
- **[Redis Integration](./redis-integration.md)** - Pub/sub messaging and caching
- **[MongoDB Storage](./mongodb-storage.md)** - Database schema and indexing

### Deployment & Operations
- **[Docker Setup](./docker-setup.md)** - Containerization and orchestration
- **[API Reference](./api-reference.md)** - Complete REST and WebSocket API documentation
- **[Monitoring](./monitoring.md)** - Health checks, metrics, and logging
- **[Troubleshooting](./troubleshooting.md)** - Common issues and solutions

### Development
- **[Architecture](./architecture.md)** - System design and component interaction
- **[Development Guide](./development.md)** - Local setup and contribution guidelines
- **[Testing](./testing.md)** - Unit, integration, and end-to-end testing

## 🚀 Quick Navigation

### For Developers
1. Start with [Architecture](./architecture.md) to understand system design
2. Follow [Development Guide](./development.md) for local setup
3. Review [Data Models](./data-models.md) for schema understanding
4. Check [API Reference](./api-reference.md) for integration details

### For Operations
1. Review [Docker Setup](./docker-setup.md) for deployment
2. Configure services using [Configuration](./configuration.md)
3. Monitor system health with [Monitoring](./monitoring.md)
4. Use [Troubleshooting](./troubleshooting.md) for issue resolution

### For End Users
1. Check [Frontend Dashboard](./frontend-dashboard.md) for UI features
2. Review [API Reference](./api-reference.md) for data access
3. Use [Monitoring](./monitoring.md) for system status

## 📖 Documentation Standards

This documentation follows these conventions:
- **Code Examples**: All code is tested and verified
- **API Endpoints**: Include request/response examples
- **Configuration**: Environment-specific settings are clearly marked
- **Cross-References**: Internal links connect related concepts
- **Version Tags**: Breaking changes and version compatibility noted

## 🔄 Last Updated

This documentation is maintained alongside the codebase. Last updated: October 2025.

For the most current information, always refer to:
- [Main README](../../README.md) - Project overview
- [Setup Guide](../../SETUP.md) - Installation instructions
- [PRD](../../PRD.md) - Product requirements and specifications
