FROM node:18-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm install --production

# Copy source code
COPY . .

# Create non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S management -u 1001

# Change ownership
RUN chown -R management:nodejs /app
USER management

EXPOSE 4000

CMD ["npm", "start"]