# Custom RAG Service with Vertex AI + Supabase + PDF Processing
FROM node:20-alpine

WORKDIR /app

# Install Python and system dependencies for pdf processing
RUN apk add --no-cache \
    python3 \
    py3-pip \
    build-base \
    cairo-dev \
    pango-dev \
    jpeg-dev \
    giflib-dev \
    librsvg-dev

# Copy package files
COPY package*.json ./
RUN npm ci --only=production

# Copy RAG service files
COPY rag-service-fixed.js .
COPY .env.example .

# Create uploads directory
RUN mkdir -p uploads && chown -R node:node /app

# Switch to non-root user
USER node

# Expose RAG service port
EXPOSE 3081

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3081/health || exit 1

CMD ["node", "rag-service-fixed.js"]