# Production Deployment Guide

## Environment Configuration

### 1. Development Environment
- **Frontend**: `http://localhost:3090`
- **Backend**: `http://localhost:3800`
- **API Proxy**: Automatically configured via Vite

### 2. Production Environment

#### Environment Variables Setup

**Root `.env` file:**
```bash
# Server Configuration
HOST=0.0.0.0
PORT=3080
DOMAIN_CLIENT=https://your-domain.com
DOMAIN_SERVER=https://your-api-domain.com

# MongoDB Configuration
MONGO_URI=mongodb://your-production-db:27017/LibreChat
```

**Client `.env.production`:**
```bash
VITE_BACKEND_URL=https://your-api-domain.com
VITE_API_URL=https://your-api-domain.com/api
VITE_WS_URL=wss://your-api-domain.com
NODE_ENV=production
```

#### Proxy Configuration

The Vite configuration automatically handles proxy setup:
- **Development**: Uses `VITE_BACKEND_URL` or defaults to `localhost:3800`
- **Production**: Uses `VITE_BACKEND_URL` for API proxy configuration

#### Build Commands

```bash
# Build for production
npm run frontend

# Start backend in production
npm run backend

# Preview build (for testing)
npm run preview
```

#### Nginx Configuration Example

```nginx
server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    # Frontend
    location / {
        root /var/www/client/dist;
        try_files $uri $uri/ /index.html;
        index index.html;
    }

    # API Proxy
    location /api/ {
        proxy_pass http://localhost:3080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # WebSocket
    location /socket.io/ {
        proxy_pass http://localhost:3080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

#### Docker Deployment

```dockerfile
# docker-compose.yml
version: '3.8'

services:
  backend:
    build: ./api
    ports:
      - "3080:3080"
    environment:
      - NODE_ENV=production
      - MONGO_URI=mongodb://mongo:27017/LibreChat
      - DOMAIN_CLIENT=https://your-domain.com
      - DOMAIN_SERVER=https://your-api-domain.com
    depends_on:
      - mongo

  frontend:
    build: ./client
    ports:
      - "80:80"
    environment:
      - VITE_BACKEND_URL=https://your-api-domain.com
    depends_on:
      - backend

  mongo:
    image: mongo:latest
    ports:
      - "27017:27017"
    volumes:
      - mongo-data:/data/db

volumes:
  mongo-data:
```

#### Verification

After deployment, verify:
1. Frontend loads at `https://your-domain.com`
2. API calls work (check browser dev tools)
3. WebSocket connections established
4. Authentication functions properly

## Troubleshooting

### Common Issues

1. **CORS Errors**: Ensure `DOMAIN_CLIENT` and `DOMAIN_SERVER` are correctly set
2. **Proxy Issues**: Verify `VITE_BACKEND_URL` in production builds
3. **WebSocket Issues**: Check WebSocket proxy configuration
4. **Environment Variables**: Ensure all required variables are set

### Testing Commands

```bash
# Test API endpoint
curl https://your-api-domain.com/api/config

# Test WebSocket
wscat -c wss://your-api-domain.com/socket.io/
```

This configuration ensures your application works seamlessly in both development and production environments.