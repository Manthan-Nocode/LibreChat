const { logger } = require('@librechat/data-schemas');

/**
 * WebSocket Security Service
 * Provides security monitoring and management for WebSocket connections
 */

class WebSocketSecurityService {
  constructor() {
    this.connections = new Map();
    this.securityEvents = [];
    this.threatDetection = {
      rateLimits: new Map(),
      connectionPatterns: new Map(),
      suspiciousIPs: new Set()
    };
    
    this.config = {
      maxConnectionsPerIP: 10,
      connectionRateLimit: 5, // connections per minute
      messageRateLimit: 100, // messages per minute
      maxMessageSize: 1024 * 1024, // 1MB
      blockDuration: 5 * 60 * 1000, // 5 minutes
      cleanupInterval: 5 * 60 * 1000 // 5 minutes
    };
    
    this.startCleanupTask();
  }

  /**
   * Register a new WebSocket connection
   */
  registerConnection(socket, req) {
    const ip = req.ip || req.connection.remoteAddress;
    const userAgent = req.headers['user-agent'];
    const connectionId = socket.id;
    
    // Check rate limits
    if (this.isRateLimited(ip)) {
      logger.warn(`WebSocket connection rate limited: ${ip}`);
      socket.disconnect(true);
      return false;
    }
    
    // Check connection limits
    if (this.getConnectionCount(ip) >= this.config.maxConnectionsPerIP) {
      logger.warn(`WebSocket connection limit exceeded: ${ip}`);
      socket.disconnect(true);
      return false;
    }
    
    // Register connection
    this.connections.set(connectionId, {
      socket,
      ip,
      userAgent,
      connectedAt: Date.now(),
      messageCount: 0,
      lastMessage: null
    });
    
    this.updateConnectionRate(ip);
    this.logSecurityEvent('connection_established', { connectionId, ip, userAgent });
    
    return true;
  }

  /**
   * Unregister a WebSocket connection
   */
  unregisterConnection(connectionId) {
    const connection = this.connections.get(connectionId);
    if (connection) {
      this.connections.delete(connectionId);
      this.logSecurityEvent('connection_closed', { connectionId, ip: connection.ip });
    }
  }

  /**
   * Validate an incoming message
   */
  validateMessage(connectionId, message) {
    const connection = this.connections.get(connectionId);
    if (!connection) {
      return false;
    }
    
    // Check message size
    if (message.length > this.config.maxMessageSize) {
      this.logSecurityEvent('message_too_large', { connectionId, size: message.length });
      return false;
    }
    
    // Check message rate
    if (this.isMessageRateLimited(connection.ip)) {
      this.logSecurityEvent('message_rate_limited', { connectionId, ip: connection.ip });
      return false;
    }
    
    // Update connection stats
    connection.messageCount++;
    connection.lastMessage = Date.now();
    
    return true;
  }

  /**
   * Check if an IP is rate limited for connections
   */
  isRateLimited(ip) {
    const rateData = this.threatDetection.rateLimits.get(ip);
    if (!rateData) {
      return false;
    }
    
    const now = Date.now();
    const windowStart = now - 60 * 1000; // 1 minute window
    
    return rateData.connections.filter(time => time > windowStart).length >= this.config.connectionRateLimit;
  }

  /**
   * Check if an IP is rate limited for messages
   */
  isMessageRateLimited(ip) {
    const rateData = this.threatDetection.rateLimits.get(ip);
    if (!rateData) {
      return false;
    }
    
    const now = Date.now();
    const windowStart = now - 60 * 1000; // 1 minute window
    
    return rateData.messages.filter(time => time > windowStart).length >= this.config.messageRateLimit;
  }

  /**
   * Get connection count for an IP
   */
  getConnectionCount(ip) {
    let count = 0;
    for (const connection of this.connections.values()) {
      if (connection.ip === ip) {
        count++;
      }
    }
    return count;
  }

  /**
   * Update connection rate tracking
   */
  updateConnectionRate(ip) {
    if (!this.threatDetection.rateLimits.has(ip)) {
      this.threatDetection.rateLimits.set(ip, {
        connections: [],
        messages: []
      });
    }
    
    const rateData = this.threatDetection.rateLimits.get(ip);
    rateData.connections.push(Date.now());
  }

  /**
   * Update message rate tracking
   */
  updateMessageRate(ip) {
    if (!this.threatDetection.rateLimits.has(ip)) {
      this.threatDetection.rateLimits.set(ip, {
        connections: [],
        messages: []
      });
    }
    
    const rateData = this.threatDetection.rateLimits.get(ip);
    rateData.messages.push(Date.now());
  }

  /**
   * Log a security event
   */
  logSecurityEvent(type, data) {
    const event = {
      type,
      timestamp: Date.now(),
      ...data
    };
    
    this.securityEvents.push(event);
    
    // Keep only last 1000 events
    if (this.securityEvents.length > 1000) {
      this.securityEvents = this.securityEvents.slice(-1000);
    }
    
    logger.info(`WebSocket Security Event: ${type}`, data);
  }

  /**
   * Get security statistics
   */
  getStats() {
    return {
      activeConnections: this.connections.size,
      securityEventsCount: this.securityEvents.length,
      rateLimitedIPs: this.threatDetection.rateLimits.size,
      suspiciousIPs: this.threatDetection.suspiciousIPs.size
    };
  }

  /**
   * Start cleanup task
   */
  startCleanupTask() {
    setInterval(() => {
      this.cleanup();
    }, this.config.cleanupInterval);
  }

  /**
   * Cleanup old data
   */
  cleanup() {
    const now = Date.now();
    const cutoff = now - 60 * 60 * 1000; // 1 hour ago
    
    // Clean old rate limit data
    for (const [ip, data] of this.threatDetection.rateLimits.entries()) {
      data.connections = data.connections.filter(time => time > cutoff);
      data.messages = data.messages.filter(time => time > cutoff);
      
      if (data.connections.length === 0 && data.messages.length === 0) {
        this.threatDetection.rateLimits.delete(ip);
      }
    }
    
    // Clean old security events
    this.securityEvents = this.securityEvents.filter(event => event.timestamp > cutoff);
  }
}

// Export singleton instance
const webSocketSecurityService = new WebSocketSecurityService();

module.exports = {
  WebSocketSecurityService,
  webSocketSecurityService
};