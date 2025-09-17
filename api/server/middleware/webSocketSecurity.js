const { logger } = require('@librechat/data-schemas');
const { webSocketSecurityService } = require('../../services/WebSocketSecurityService');
const { getRoomSecurityService } = require('../../services/RoomSecurityService');
const websocketConfig = require('../../config/websocketSecurity');

/**
 * Enhanced WebSocket Security Middleware
 * Provides comprehensive security for WebSocket connections
 */

class WebSocketSecurityMiddleware {
  constructor() {
    this.securityService = webSocketSecurityService;
    this.config = websocketConfig;
  }

  /**
   * Create middleware for Socket.IO server configuration
   */
  createSocketIOConfig() {
    return {
      // CORS configuration
      cors: {
        origin: (origin, callback) => {
          if (!this.config.cors.enabled) {
            return callback(null, true);
          }

          if (!origin) {
            return callback(null, true); // Allow same-origin
          }

          const allowedOrigins = this.config.cors.origins;
          const isAllowed = allowedOrigins.some(allowedOrigin => {
            if (allowedOrigin === '*') return true;
            if (allowedOrigin === origin) return true;
            if (allowedOrigin.includes('*')) {
              const regex = new RegExp(allowedOrigin.replace(/\*/g, '.*'));
              return regex.test(origin);
            }
            return false;
          });

          if (isAllowed) {
            callback(null, true);
          } else {
            logger.warn(`[WebSocketSecurity] Origin not allowed: ${origin}`);
            callback(new Error('Origin not allowed'));
          }
        },
        methods: this.config.cors.methods,
        allowedHeaders: this.config.cors.allowedHeaders,
        exposedHeaders: this.config.cors.exposedHeaders,
        credentials: this.config.cors.credentials,
        maxAge: this.config.cors.maxAge
      },

      // Transport configuration
      transports: this.config.transports.allowed,
      allowUpgrade: this.config.transports.allowUpgrade,
      upgradeTimeout: this.config.transports.upgradeTimeout,
      pingTimeout: this.config.connection.pingTimeout,
      pingInterval: this.config.connection.pingInterval,

      // Connection limits
      maxHttpBufferSize: this.config.message.maxSize,
      connectTimeout: this.config.connection.handshakeTimeout,

      // Security configuration
      allowRequest: (req, callback) => {
        this.handleAllowRequest(req, callback);
      },

      // Engine.IO configuration
      allowEIO3: false, // Disable old Engine.IO protocol for security
      cookie: {
        name: 'io',
        httpOnly: true,
        secure: this.config.ssl.enabled,
        sameSite: 'strict'
      }
    };
  }

  /**
   * Handle allowRequest for additional security checks
   */
  async handleAllowRequest(req, callback) {
    try {
      const startTime = Date.now();

      // Security check: User-Agent validation
      const userAgent = req.headers['user-agent'];
      if (!this.validateUserAgent(userAgent)) {
        logger.warn(`[WebSocketSecurity] Invalid User-Agent: ${userAgent}`);
        return callback(new Error('Invalid User-Agent'));
      }

      // Security check: IP-based filtering
      const clientIP = this.getClientIP(req);
      if (this.isIPBlocked(clientIP)) {
        logger.warn(`[WebSocketSecurity] Blocked IP attempt: ${clientIP}`);
        return callback(new Error('Access denied'));
      }

      // Security check: Request size validation
      const contentLength = parseInt(req.headers['content-length']);
      if (contentLength && contentLength > this.config.message.maxSize) {
        logger.warn(`[WebSocketSecurity] Request too large: ${contentLength} bytes`);
        return callback(new Error('Request too large'));
      }

      // Security check: Header validation
      if (!this.validateHeaders(req.headers)) {
        logger.warn(`[WebSocketSecurity] Invalid headers from: ${clientIP}`);
        return callback(new Error('Invalid headers'));
      }

      // Security check: Rate limiting for connection attempts
      if (this.isConnectionRateLimited(clientIP)) {
        logger.warn(`[WebSocketSecurity] Connection rate limited: ${clientIP}`);
        return callback(new Error('Too many connection attempts'));
      }

      // Security check: Protocol validation
      if (!this.validateProtocol(req.headers)) {
        logger.warn(`[WebSocketSecurity] Invalid protocol from: ${clientIP}`);
        return callback(new Error('Invalid protocol'));
      }

      // Security check: TLS validation if SSL enabled
      if (this.config.ssl.enabled && !this.validateTLS(req)) {
        logger.warn(`[WebSocketSecurity] Invalid TLS from: ${clientIP}`);
        return callback(new Error('Invalid TLS connection'));
      }

      // Log successful security check
      const checkTime = Date.now() - startTime;
      if (this.config.monitoring.logConnections) {
        logger.debug(`[WebSocketSecurity] Connection security check completed`, {
          ip: clientIP,
          userAgent: userAgent,
          checkTime
        });
      }

      callback(null, true);

    } catch (error) {
      logger.error('[WebSocketSecurity] Allow request error:', error);
      callback(new Error('Security check failed'));
    }
  }

  /**
   * Create authentication middleware for Socket.IO
   */
  createAuthMiddleware() {
    return async (socket, next) => {
      try {
        // Apply security headers
        this.applySecurityHeaders(socket);

        // Enhanced authentication
        await this.securityService.authenticateConnection(socket, next);

        // Set up post-authentication monitoring
        this.setupConnectionMonitoring(socket);

      } catch (error) {
        logger.error('[WebSocketSecurity] Authentication middleware error:', error);
        next(new Error('Authentication failed'));
      }
    };
  }

  /**
   * Create message validation middleware
   */
  createMessageValidationMiddleware() {
    return (socket, next) => {
      // Override the socket's emit and on methods for security
      this.secureSocketMethods(socket);
      next();
    };
  }

  /**
   * Create room security middleware
   */
  createRoomSecurityMiddleware() {
    return (socket, next) => {
      // Secure room operations
      this.secureRoomOperations(socket);
      next();
    };
  }

  /**
   * Apply security headers to WebSocket connection
   */
  applySecurityHeaders(socket) {
    if (!this.config.headers.enabled) return;

    const res = socket.request.res;
    if (!res) return;

    // Apply security headers
    res.setHeader('X-Content-Type-Options', this.config.headers.xContentTypeOptions);
    res.setHeader('X-Frame-Options', this.config.headers.xFrameOptions);
    res.setHeader('X-XSS-Protection', this.config.headers.xXSSProtection);
    res.setHeader('Strict-Transport-Security', this.config.headers.strictTransportSecurity);
    res.setHeader('Referrer-Policy', this.config.headers.referrerPolicy);
    res.setHeader('Permissions-Policy', this.config.headers.permissionsPolicy);
    
    // Apply Content Security Policy - DISABLED to prevent browser errors
    if (this.config.headers.contentSecurityPolicy && this.config.headers.contentSecurityPolicy !== null) {
      res.setHeader('Content-Security-Policy', this.config.headers.contentSecurityPolicy);
    }

    // Add WebSocket-specific headers
    res.setHeader('X-WebSocket-Version', '13');
    res.setHeader('X-WebSocket-Protocol', 'chat');
  }

  /**
   * Set up connection monitoring
   */
  setupConnectionMonitoring(socket) {
    if (!this.config.monitoring.enabled) return;

    // Monitor connection lifecycle
    socket.on('disconnect', (reason) => {
      this.handleDisconnection(socket, reason);
    });

    // Monitor for suspicious activity
    if (this.config.threatDetection.enabled) {
      setInterval(() => {
        this.securityService.monitorSuspiciousActivity(socket);
      }, 30000); // Check every 30 seconds
    }

    // Track connection metrics
    if (this.config.monitoring.enableMetrics) {
      this.trackConnectionMetrics(socket);
    }
  }

  /**
   * Secure socket methods for enhanced security
   */
  secureSocketMethods(socket) {
    const originalEmit = socket.emit;
    const originalOn = socket.on;
    const originalJoin = socket.join;
    const originalLeave = socket.leave;

    // Secure emit method
    socket.emit = function(event, ...args) {
      // Validate event type
      if (!this.config.message.allowedTypes.includes(event)) {
        logger.warn(`[WebSocketSecurity] Invalid emit event: ${event}`);
        return false;
      }

      // Validate message data
      for (const arg of args) {
        if (typeof arg === 'object' && arg !== null) {
          const validation = this.securityService.validateMessage(socket, JSON.stringify(arg));
          if (!validation.valid) {
            logger.warn(`[WebSocketSecurity] Invalid emit data: ${validation.error}`);
            return false;
          }
        }
      }

      return originalEmit.call(this, event, ...args);
    }.bind(this);

    // Secure on method
    socket.on = function(event, callback) {
      // Validate event type
      if (!this.config.message.allowedTypes.includes(event)) {
        logger.warn(`[WebSocketSecurity] Invalid on event: ${event}`);
        return socket;
      }

      // Wrap callback for security
      const secureCallback = (...args) => {
        // Validate message data
        for (const arg of args) {
          if (typeof arg === 'object' && arg !== null) {
            const validation = this.securityService.validateMessage(socket, JSON.stringify(arg));
            if (!validation.valid) {
              logger.warn(`[WebSocketSecurity] Invalid on data: ${validation.error}`);
              return;
            }
          }
        }

        // Call original callback
        return callback(...args);
      };

      return originalOn.call(this, event, secureCallback);
    }.bind(this);

    // Secure join method
    socket.join = function(room, callback) {
      // Validate room access
      const validation = this.securityService.validateRoomAccess(socket, room, 'join');
      if (!validation.valid) {
        logger.warn(`[WebSocketSecurity] Unauthorized room join: ${room} - ${validation.error}`);
        if (callback) callback(new Error(validation.error));
        return socket;
      }

      return originalJoin.call(this, room, callback);
    }.bind(this);

    // Secure leave method
    socket.leave = function(room, callback) {
      // Validate room access
      const validation = this.securityService.validateRoomAccess(socket, room, 'leave');
      if (!validation.valid) {
        logger.warn(`[WebSocketSecurity] Unauthorized room leave: ${room} - ${validation.error}`);
        if (callback) callback(new Error(validation.error));
        return socket;
      }

      return originalLeave.call(this, room, callback);
    }.bind(this);
  }

  /**
   * Secure room operations
   */
  secureRoomOperations(socket) {
    const roomSecurityService = getRoomSecurityService();
    
    // Monitor room operations
    const originalJoin = socket.join;
    const originalLeave = socket.leave;
    const originalTo = socket.to;

    // Enhanced join with validation
    socket.join = function(room, callback) {
      const result = roomSecurityService.joinRoom(socket, room);
      if (!result.success) {
        webSocketSecurityService.recordSecurityEvent('unauthorized_room_join', {
          socketId: socket.id,
          userId: socket.user?._id,
          room,
          error: result.error
        });
        if (callback) callback(new Error(result.error));
        return socket;
      }

      return originalJoin.call(this, room, callback);
    }.bind(this);

    // Enhanced leave with validation
    socket.leave = function(room, callback) {
      const result = roomSecurityService.leaveRoom(socket, room);
      if (!result.success) {
        webSocketSecurityService.recordSecurityEvent('unauthorized_room_leave', {
          socketId: socket.id,
          userId: socket.user?._id,
          room,
          error: result.error
        });
        if (callback) callback(new Error(result.error));
        return socket;
      }

      return originalLeave.call(this, room, callback);
    }.bind(this);

    // Enhanced to with validation
    socket.to = function(room) {
      const permission = roomSecurityService.checkRoomPermission(socket.user, room, 'send');
      if (!permission.hasPermission) {
        webSocketSecurityService.recordSecurityEvent('unauthorized_room_send', {
          socketId: socket.id,
          userId: socket.user?._id,
          room,
          error: permission.reason
        });
        // Return a dummy socket that does nothing
        return { emit: () => false, to: () => this };
      }

      return originalTo.call(this, room);
    }.bind(this);
  }

  /**
   * Handle disconnection
   */
  handleDisconnection(socket, reason) {
    const user = socket.user;
    const clientIP = this.getClientIP(socket.request);

    // Log disconnection
    if (this.config.monitoring.logConnections) {
      logger.info(`[WebSocketSecurity] Client disconnected`, {
        socketId: socket.id,
        userId: user?._id,
        reason,
        ip: clientIP,
        duration: Date.now() - (socket.connectedAt || Date.now())
      });
    }

    // Clean up connection tracking
    this.securityService.connectionTracker.delete(socket.id);

    // Record security event for suspicious disconnections
    if (reason === 'transport error' || reason === 'ping timeout') {
      this.securityService.recordSecurityEvent('suspicious_disconnection', {
        socketId: socket.id,
        userId: user?._id,
        reason,
        ip: clientIP
      });
    }
  }

  /**
   * Track connection metrics
   */
  trackConnectionMetrics(socket) {
    const startTime = Date.now();
    let messageCount = 0;
    let byteCount = 0;

    // Track message metrics
    socket.on('message', (data) => {
      messageCount++;
      byteCount += Buffer.byteLength(JSON.stringify(data));
    });

    // Track on disconnect
    socket.on('disconnect', () => {
      const duration = Date.now() - startTime;
      
      // Record metrics
      if (this.config.monitoring.enableMetrics) {
        this.securityService.recordSecurityEvent('connection_metrics', {
          socketId: socket.id,
          userId: socket.user?._id,
          duration,
          messageCount,
          byteCount,
          averageMessageSize: byteCount / messageCount
        });
      }
    });
  }

  // Helper methods

  validateUserAgent(userAgent) {
    if (!userAgent) return false;
    
    // Block suspicious user agents
    const blockedAgents = [
      /bot/i, /crawler/i, /spider/i, /scanner/i,
      /curl/i, /wget/i, /postman/i, /insomnia/i
    ];

    return !blockedAgents.some(pattern => pattern.test(userAgent));
  }

  getClientIP(req) {
    return req.headers['x-forwarded-for'] || 
           req.headers['x-real-ip'] || 
           req.connection.remoteAddress || 
           req.socket.remoteAddress;
  }

  isIPBlocked(ip) {
    return this.securityService.blacklist.has(ip);
  }

  validateHeaders(headers) {
    // Check for suspicious headers
    const suspiciousHeaders = [
      'x-forwarded-host', 'x-forwarded-server', 'x-forwarded-ssl',
      'x-real-ip', 'x-originating-ip', 'x-remote-ip', 'x-remote-addr'
    ];

    const headerKeys = Object.keys(headers).map(key => key.toLowerCase());
    
    // Check for too many headers
    if (headerKeys.length > 50) {
      return false;
    }

    // Check for suspicious header combinations
    const suspiciousCount = suspiciousHeaders.filter(header => 
      headerKeys.includes(header)
    ).length;

    if (suspiciousCount > 3) {
      return false;
    }

    return true;
  }

  isConnectionRateLimited(ip) {
    return this.securityService.isRateLimited(ip, 'connection');
  }

  validateProtocol(headers) {
    // Check for valid WebSocket protocol headers
    const upgradeHeader = headers.upgrade?.toLowerCase();
    const connectionHeader = headers.connection?.toLowerCase();

    if (upgradeHeader !== 'websocket') {
      return false;
    }

    if (!connectionHeader || !connectionHeader.includes('upgrade')) {
      return false;
    }

    return true;
  }

  validateTLS(req) {
    if (!this.config.ssl.enabled) return true;

    // Check if connection is secure
    if (req.secure) return true;

    // Check for SSL forwarding headers
    const forwardedProto = req.headers['x-forwarded-proto'];
    if (forwardedProto === 'https') return true;

    return false;
  }

  exceedsRoomLimits(socket) {
    if (!socket.rooms) return false;
    
    const roomCount = socket.rooms.size;
    const maxRooms = this.config.rooms.maxRoomsPerUser;
    
    return roomCount > maxRooms;
  }

  /**
   * Get security statistics
   */
  getSecurityStats() {
    return this.securityService.getSecurityStats();
  }

  /**
   * Get security report
   */
  getSecurityReport() {
    return this.securityService.getSecurityReport();
  }
}

// Export singleton instance
const webSocketSecurityMiddleware = new WebSocketSecurityMiddleware();

module.exports = {
  WebSocketSecurityMiddleware,
  webSocketSecurityMiddleware
};