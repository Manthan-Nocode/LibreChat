const { logger } = require('@librechat/data-schemas');
const { getUniversityErrorHandler } = require('../services/UniversityErrorHandler');

/**
 * WebSocket Error Handling Service
 * Provides comprehensive error handling for WebSocket connections and events
 */

class WebSocketErrorHandler {
  constructor() {
    this.errorCategories = {
      CONNECTION: 'connection',
      AUTHENTICATION: 'authentication',
      AUTHORIZATION: 'authorization',
      MESSAGE: 'message',
      ROOM: 'room',
      BROADCAST: 'broadcast',
      TIMEOUT: 'timeout',
      RECONNECT: 'reconnect',
      SYSTEM: 'system'
    };
    
    this.connectionErrors = new Map();
    this.errorRecoveryStrategies = new Map();
    this.circuitBreakers = new Map();
    
    this.config = {
      maxConnectionErrors: 5,
      errorWindow: 60000, // 1 minute
      reconnectDelay: 5000,
      maxReconnectAttempts: 3,
      enableCircuitBreaker: true,
      circuitBreakerThreshold: 5,
      circuitBreakerTimeout: 30000 // 30 seconds
    };
    
    this.initializeWebSocketErrorHandling();
  }
  
  /**
   * Initialize WebSocket error handling
   */
  initializeWebSocketErrorHandling() {
    // Initialize recovery strategies
    this.initializeRecoveryStrategies();
    
    // Start periodic cleanup
    this.startPeriodicCleanup();
    
    logger.info('[WebSocketErrorHandler] WebSocket error handling initialized');
  }
  
  /**
   * Initialize recovery strategies
   */
  initializeRecoveryStrategies() {
    // Connection recovery strategy
    this.errorRecoveryStrategies.set('connection_failed', async (error, socket) => {
      logger.info('[WebSocketErrorHandler] Attempting connection recovery');
      
      if (socket.reconnectAttempts < this.config.maxReconnectAttempts) {
        socket.reconnectAttempts++;
        
        // Delay reconnection
        await new Promise(resolve => 
          setTimeout(resolve, this.config.reconnectDelay * socket.reconnectAttempts)
        );
        
        return { success: true, action: 'reconnect_attempt', attempts: socket.reconnectAttempts };
      }
      
      return { success: false, action: 'max_reconnect_attempts_reached' };
    });
    
    // Authentication recovery strategy
    this.errorRecoveryStrategies.set('authentication_failed', async (error, socket) => {
      logger.info('[WebSocketErrorHandler] Attempting authentication recovery');
      
      // Clear any stored tokens
      if (socket.request) {
        socket.request.headers.authorization = null;
      }
      
      // Request re-authentication
      socket.emit('reauthenticate', {
        reason: 'authentication_failed',
        message: 'Please authenticate again'
      });
      
      return { success: true, action: 'reauthentication_requested' };
    });
    
    // Room operation recovery strategy
    this.errorRecoveryStrategies.set('room_operation_failed', async (error, socket) => {
      logger.info('[WebSocketErrorHandler] Attempting room operation recovery');
      
      // Leave problematic rooms
      if (socket.rooms) {
        const rooms = Array.from(socket.rooms);
        rooms.forEach(room => {
          if (room !== socket.id) {
            socket.leave(room);
          }
        });
      }
      
      return { success: true, action: 'rooms_reset' };
    });
    
    // Message recovery strategy
    this.errorRecoveryStrategies.set('message_failed', async (error, socket) => {
      logger.info('[WebSocketErrorHandler] Attempting message recovery');
      
      // Clear message queue if it exists
      if (socket.messageQueue) {
        socket.messageQueue = [];
      }
      
      return { success: true, action: 'message_queue_cleared' };
    });
  }
  
  /**
   * Handle WebSocket connection error
   */
  handleConnectionError(socket, error) {
    const errorInfo = {
      type: 'connection_error',
      socketId: socket.id,
      error: error.message || 'Unknown connection error',
      category: this.errorCategories.CONNECTION,
      timestamp: new Date(),
      stack: error.stack
    };
    
    // Track connection errors
    this.trackConnectionError(socket.id, errorInfo);
    
    // Check circuit breaker
    if (this.config.enableCircuitBreaker && this.isCircuitBreakerTripped(socket.id)) {
      this.handleCircuitBreakerTripped(socket, errorInfo);
      return;
    }
    
    // Log the error
    logger.error('[WebSocketErrorHandler] Connection error:', errorInfo);
    
    // Attempt recovery
    this.attemptRecovery(socket, errorInfo);
    
    // Notify client
    this.notifyClient(socket, 'connection_error', errorInfo);
  }
  
  /**
   * Handle WebSocket authentication error
   */
  handleAuthenticationError(socket, error) {
    const errorInfo = {
      type: 'authentication_error',
      socketId: socket.id,
      error: error.message || 'Authentication failed',
      category: this.errorCategories.AUTHENTICATION,
      timestamp: new Date(),
      stack: error.stack
    };
    
    logger.warn('[WebSocketErrorHandler] Authentication error:', errorInfo);
    
    // Track error
    this.trackConnectionError(socket.id, errorInfo);
    
    // Attempt recovery
    this.attemptRecovery(socket, errorInfo);
    
    // Notify client
    this.notifyClient(socket, 'authentication_error', errorInfo);
    
    // Disconnect socket if authentication fails repeatedly
    if (this.getConnectionErrorCount(socket.id) > 3) {
      socket.disconnect(true);
    }
  }
  
  /**
   * Handle WebSocket authorization error
   */
  handleAuthorizationError(socket, error) {
    const errorInfo = {
      type: 'authorization_error',
      socketId: socket.id,
      error: error.message || 'Authorization failed',
      category: this.errorCategories.AUTHORIZATION,
      timestamp: new Date(),
      stack: error.stack,
      requiredRole: error.requiredRole,
      requiredDepartment: error.requiredDepartment
    };
    
    logger.warn('[WebSocketErrorHandler] Authorization error:', errorInfo);
    
    // Notify client
    this.notifyClient(socket, 'authorization_error', errorInfo);
  }
  
  /**
   * Handle WebSocket message error
   */
  handleMessageError(socket, error, event, data) {
    const errorInfo = {
      type: 'message_error',
      socketId: socket.id,
      error: error.message || 'Message processing failed',
      category: this.errorCategories.MESSAGE,
      timestamp: new Date(),
      stack: error.stack,
      event,
      data: this.sanitizeData(data)
    };
    
    logger.error('[WebSocketErrorHandler] Message error:', errorInfo);
    
    // Track error
    this.trackConnectionError(socket.id, errorInfo);
    
    // Attempt recovery
    this.attemptRecovery(socket, errorInfo);
    
    // Notify client
    this.notifyClient(socket, 'message_error', errorInfo);
  }
  
  /**
   * Handle WebSocket room error
   */
  handleRoomError(socket, error, room, operation) {
    const errorInfo = {
      type: 'room_error',
      socketId: socket.id,
      error: error.message || 'Room operation failed',
      category: this.errorCategories.ROOM,
      timestamp: new Date(),
      stack: error.stack,
      room,
      operation
    };
    
    logger.error('[WebSocketErrorHandler] Room error:', errorInfo);
    
    // Track error
    this.trackConnectionError(socket.id, errorInfo);
    
    // Attempt recovery
    this.attemptRecovery(socket, errorInfo);
    
    // Notify client
    this.notifyClient(socket, 'room_error', errorInfo);
  }
  
  /**
   * Handle WebSocket broadcast error
   */
  handleBroadcastError(socket, error, room, event) {
    const errorInfo = {
      type: 'broadcast_error',
      socketId: socket.id,
      error: error.message || 'Broadcast failed',
      category: this.errorCategories.BROADCAST,
      timestamp: new Date(),
      stack: error.stack,
      room,
      event
    };
    
    logger.error('[WebSocketErrorHandler] Broadcast error:', errorInfo);
    
    // Track error
    this.trackConnectionError(socket.id, errorInfo);
    
    // Notify client
    this.notifyClient(socket, 'broadcast_error', errorInfo);
  }
  
  /**
   * Handle WebSocket timeout error
   */
  handleTimeoutError(socket, operation, timeout) {
    const errorInfo = {
      type: 'timeout_error',
      socketId: socket.id,
      error: `${operation} timed out after ${timeout}ms`,
      category: this.errorCategories.TIMEOUT,
      timestamp: new Date(),
      operation,
      timeout
    };
    
    logger.warn('[WebSocketErrorHandler] Timeout error:', errorInfo);
    
    // Track error
    this.trackConnectionError(socket.id, errorInfo);
    
    // Notify client
    this.notifyClient(socket, 'timeout_error', errorInfo);
  }
  
  /**
   * Handle WebSocket reconnection error
   */
  handleReconnectionError(socket, error, attempt) {
    const errorInfo = {
      type: 'reconnection_error',
      socketId: socket.id,
      error: error.message || 'Reconnection failed',
      category: this.errorCategories.RECONNECT,
      timestamp: new Date(),
      stack: error.stack,
      attempt
    };
    
    logger.warn('[WebSocketErrorHandler] Reconnection error:', errorInfo);
    
    // Track error
    this.trackConnectionError(socket.id, errorInfo);
    
    // Check if max attempts reached
    if (attempt >= this.config.maxReconnectAttempts) {
      this.notifyClient(socket, 'reconnection_failed', {
        message: 'Maximum reconnection attempts reached',
        attempts: attempt
      });
      
      // Disconnect socket
      socket.disconnect(true);
    }
  }
  
  /**
   * Track connection errors
   */
  trackConnectionError(socketId, errorInfo) {
    if (!this.connectionErrors.has(socketId)) {
      this.connectionErrors.set(socketId, []);
    }
    
    const errors = this.connectionErrors.get(socketId);
    errors.push(errorInfo);
    
    // Clean old errors
    const cutoffTime = Date.now() - this.config.errorWindow;
    const recentErrors = errors.filter(error => 
      error.timestamp.getTime() > cutoffTime
    );
    
    this.connectionErrors.set(socketId, recentErrors);
  }
  
  /**
   * Get connection error count
   */
  getConnectionErrorCount(socketId) {
    const errors = this.connectionErrors.get(socketId) || [];
    const cutoffTime = Date.now() - this.config.errorWindow;
    
    return errors.filter(error => error.timestamp.getTime() > cutoffTime).length;
  }
  
  /**
   * Check if circuit breaker is tripped
   */
  isCircuitBreakerTripped(socketId) {
    const circuitBreaker = this.circuitBreakers.get(socketId);
    if (!circuitBreaker) return false;
    
    const now = Date.now();
    if (now - circuitBreaker.trippedAt > this.config.circuitBreakerTimeout) {
      // Reset circuit breaker
      this.circuitBreakers.delete(socketId);
      return false;
    }
    
    return circuitBreaker.tripped;
  }
  
  /**
   * Handle circuit breaker tripped
   */
  handleCircuitBreakerTripped(socket, errorInfo) {
    logger.warn('[WebSocketErrorHandler] Circuit breaker tripped for socket:', socket.id);
    
    // Notify client
    this.notifyClient(socket, 'circuit_breaker_tripped', {
      message: 'Connection temporarily blocked due to errors',
      retryAfter: this.config.circuitBreakerTimeout
    });
    
    // Disconnect socket
    socket.disconnect(true);
  }
  
  /**
   * Attempt error recovery
   */
  async attemptRecovery(socket, errorInfo) {
    const recoveryKey = this.getRecoveryKey(errorInfo);
    const strategy = this.errorRecoveryStrategies.get(recoveryKey);
    
    if (!strategy) {
      return; // No recovery strategy available
    }
    
    try {
      const result = await strategy(errorInfo, socket);
      
      logger.info('[WebSocketErrorHandler] Recovery attempted:', {
        socketId: socket.id,
        recoveryKey,
        success: result.success,
        action: result.action
      });
      
      return result;
    } catch (recoveryError) {
      logger.error('[WebSocketErrorHandler] Recovery failed:', {
        socketId: socket.id,
        recoveryKey,
        recoveryError: recoveryError.message
      });
      
      return { success: false, action: 'recovery_failed', error: recoveryError };
    }
  }
  
  /**
   * Get recovery key for error
   */
  getRecoveryKey(errorInfo) {
    switch (errorInfo.category) {
      case this.errorCategories.CONNECTION:
        return 'connection_failed';
      case this.errorCategories.AUTHENTICATION:
        return 'authentication_failed';
      case this.errorCategories.ROOM:
        return 'room_operation_failed';
      case this.errorCategories.MESSAGE:
        return 'message_failed';
      default:
        return null;
    }
  }
  
  /**
   * Notify client of error
   */
  notifyClient(socket, type, errorInfo) {
    const clientMessage = {
      type,
      message: this.getClientMessage(errorInfo),
      timestamp: errorInfo.timestamp,
      severity: this.getErrorSeverity(errorInfo)
    };
    
    // Include additional context for admin users
    if (socket.user?.role === 'UNIVERSITY_ADMIN') {
      clientMessage.debug = {
        category: errorInfo.category,
        stack: errorInfo.stack,
        context: errorInfo.context
      };
    }
    
    socket.emit('error', clientMessage);
  }
  
  /**
   * Get client-friendly error message
   */
  getClientMessage(errorInfo) {
    const messages = {
      connection_error: 'Connection error occurred. Please check your internet connection.',
      authentication_error: 'Authentication failed. Please log in again.',
      authorization_error: 'You do not have permission for this action.',
      message_error: 'Failed to process your message. Please try again.',
      room_error: 'Room operation failed. Please try again.',
      broadcast_error: 'Failed to broadcast message. Please try again.',
      timeout_error: 'Operation timed out. Please try again.',
      reconnection_error: 'Reconnection failed. Please refresh the page.',
      circuit_breaker_tripped: 'Connection temporarily blocked. Please try again later.'
    };
    
    return messages[errorInfo.type] || 'An error occurred. Please try again.';
  }
  
  /**
   * Get error severity
   */
  getErrorSeverity(errorInfo) {
    const severities = {
      connection_error: 'high',
      authentication_error: 'high',
      authorization_error: 'medium',
      message_error: 'medium',
      room_error: 'medium',
      broadcast_error: 'low',
      timeout_error: 'low',
      reconnection_error: 'high',
      circuit_breaker_tripped: 'high'
    };
    
    return severities[errorInfo.type] || 'medium';
  }
  
  /**
   * Sanitize data for logging
   */
  sanitizeData(data) {
    if (!data || typeof data !== 'object') {
      return data;
    }
    
    const sensitiveFields = ['password', 'token', 'secret', 'key', 'auth'];
    const sanitized = { ...data };
    
    Object.keys(sanitized).forEach(key => {
      if (sensitiveFields.some(field => key.toLowerCase().includes(field))) {
        sanitized[key] = '[REDACTED]';
      }
    });
    
    return sanitized;
  }
  
  /**
   * Start periodic cleanup
   */
  startPeriodicCleanup() {
    setInterval(() => {
      this.performCleanup();
    }, 5 * 60 * 1000); // Every 5 minutes
  }
  
  /**
   * Perform cleanup operations
   */
  performCleanup() {
    const now = Date.now();
    const cutoffTime = now - this.config.errorWindow;
    
    // Clean up old connection errors
    for (const [socketId, errors] of this.connectionErrors) {
      const recentErrors = errors.filter(error => 
        error.timestamp.getTime() > cutoffTime
      );
      
      if (recentErrors.length === 0) {
        this.connectionErrors.delete(socketId);
      } else {
        this.connectionErrors.set(socketId, recentErrors);
      }
    }
    
    // Clean up expired circuit breakers
    for (const [socketId, circuitBreaker] of this.circuitBreakers) {
      if (now - circuitBreaker.trippedAt > this.config.circuitBreakerTimeout) {
        this.circuitBreakers.delete(socketId);
      }
    }
    
    logger.debug('[WebSocketErrorHandler] Cleanup completed');
  }
  
  /**
   * Get error statistics
   */
  getErrorStats() {
    const stats = {
      totalConnections: this.connectionErrors.size,
      activeCircuitBreakers: this.circuitBreakers.size,
      errorCounts: {},
      recentErrors: []
    };
    
    // Count errors by type
    for (const errors of this.connectionErrors.values()) {
      errors.forEach(error => {
        stats.errorCounts[error.type] = (stats.errorCounts[error.type] || 0) + 1;
      });
    }
    
    // Get recent errors
    const cutoffTime = Date.now() - this.config.errorWindow;
    for (const errors of this.connectionErrors.values()) {
      const recentErrors = errors.filter(error => 
        error.timestamp.getTime() > cutoffTime
      );
      stats.recentErrors.push(...recentErrors);
    }
    
    return stats;
  }
  
  /**
   * Reset circuit breaker for socket
   */
  resetCircuitBreaker(socketId) {
    this.circuitBreakers.delete(socketId);
    logger.info(`[WebSocketErrorHandler] Circuit breaker reset for socket: ${socketId}`);
  }
  
  /**
   * Manually trigger circuit breaker
   */
  triggerCircuitBreaker(socketId, reason = 'manual') {
    this.circuitBreakers.set(socketId, {
      tripped: true,
      trippedAt: Date.now(),
      reason
    });
    
    logger.info(`[WebSocketErrorHandler] Circuit breaker triggered for socket: ${socketId}`);
  }
}

// Singleton instance
let webSocketErrorHandlerInstance = null;

/**
 * Get WebSocket error handler instance
 */
function getWebSocketErrorHandler() {
  if (!webSocketErrorHandlerInstance) {
    webSocketErrorHandlerInstance = new WebSocketErrorHandler();
  }
  return webSocketErrorHandlerInstance;
}

module.exports = {
  WebSocketErrorHandler,
  getWebSocketErrorHandler
};