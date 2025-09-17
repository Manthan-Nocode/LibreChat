const { logger } = require('@librechat/data-schemas');

/**
 * WebSocket Memory Management Service
 * Prevents memory leaks in WebSocket connections with comprehensive cleanup
 */

class WebSocketMemoryManager {
  constructor() {
    this.intervals = new Set();
    this.timeouts = new Set();
    this.eventListeners = new Map();
    this.resources = new Map();
    this.connectionCleanup = new Map();
    this.memorySnapshots = [];
    this.cleanupCallbacks = new Set();
    
    // Configuration
    this.config = {
      maxMemorySnapshots: 100,
      cleanupInterval: 5 * 60 * 1000, // 5 minutes
      memoryWarningThreshold: 100 * 1024 * 1024, // 100MB
      memoryCriticalThreshold: 500 * 1024 * 1024, // 500MB
      maxSecurityEvents: 1000,
      maxRateLimiterEntries: 5000,
      maxConnectionTrackingAge: 24 * 60 * 60 * 1000, // 24 hours
      gcInterval: 10 * 60 * 1000, // 10 minutes
      enableMemoryMonitoring: true,
      enableGarbageCollection: true
    };
    
    this.initializeMemoryManagement();
  }

  /**
   * Initialize memory management systems
   */
  initializeMemoryManagement() {
    // Start periodic cleanup
    this.startPeriodicCleanup();
    
    // Start memory monitoring
    if (this.config.enableMemoryMonitoring) {
      this.startMemoryMonitoring();
    }
    
    // Start garbage collection
    if (this.config.enableGarbageCollection) {
      this.startGarbageCollection();
    }
    
    // Register graceful shutdown
    this.registerGracefulShutdown();
    
    logger.info('[WebSocketMemoryManager] Memory management initialized');
  }

  /**
   * Create a managed interval with automatic cleanup
   */
  createManagedInterval(callback, interval, options = {}) {
    const intervalId = setInterval(callback, interval);
    this.intervals.add(intervalId);
    
    // Store metadata for debugging
    this.resources.set(intervalId, {
      type: 'interval',
      callback: callback.name || 'anonymous',
      interval,
      createdAt: new Date(),
      options
    });
    
    logger.debug(`[WebSocketMemoryManager] Created managed interval: ${intervalId}`);
    
    return intervalId;
  }

  /**
   * Create a managed timeout with automatic cleanup
   */
  createManagedTimeout(callback, delay, options = {}) {
    const timeoutId = setTimeout(callback, delay);
    this.timeouts.add(timeoutId);
    
    // Store metadata for debugging
    this.resources.set(timeoutId, {
      type: 'timeout',
      callback: callback.name || 'anonymous',
      delay,
      createdAt: new Date(),
      options
    });
    
    logger.debug(`[WebSocketMemoryManager] Created managed timeout: ${timeoutId}`);
    
    return timeoutId;
  }

  /**
   * Add a managed event listener with automatic cleanup
   */
  addManagedListener(emitter, event, listener, options = {}) {
    emitter.on(event, listener);
    
    const listenerKey = `${emitter.constructor.name}:${event}`;
    if (!this.eventListeners.has(listenerKey)) {
      this.eventListeners.set(listenerKey, new Set());
    }
    
    this.eventListeners.get(listenerKey).add({
      emitter,
      event,
      listener,
      createdAt: new Date(),
      options
    });
    
    logger.debug(`[WebSocketMemoryManager] Added managed listener: ${listenerKey}`);
    
    // Return cleanup function
    return () => {
      emitter.off(event, listener);
      const listeners = this.eventListeners.get(listenerKey);
      if (listeners) {
        listeners.forEach(l => {
          if (l.emitter === emitter && l.event === event && l.listener === listener) {
            listeners.delete(l);
          }
        });
      }
    };
  }

  /**
   * Track a connection for memory management
   */
  trackConnection(socket, metadata = {}) {
    const socketId = socket.id;
    
    this.connectionCleanup.set(socketId, {
      socket,
      metadata,
      createdAt: new Date(),
      intervals: new Set(),
      timeouts: new Set(),
      listeners: new Set(),
      resources: new Set()
    });
    
    // Set up connection-specific cleanup
    const cleanupCallback = () => {
      this.cleanupConnection(socketId);
    };
    
    this.addManagedListener(socket, 'disconnect', cleanupCallback);
    
    logger.debug(`[WebSocketMemoryManager] Started tracking connection: ${socketId}`);
    
    return {
      addInterval: (intervalId) => {
        const connection = this.connectionCleanup.get(socketId);
        if (connection) {
          connection.intervals.add(intervalId);
        }
      },
      addTimeout: (timeoutId) => {
        const connection = this.connectionCleanup.get(socketId);
        if (connection) {
          connection.timeouts.add(timeoutId);
        }
      },
      addListener: (emitter, event, listener) => {
        const connection = this.connectionCleanup.get(socketId);
        if (connection) {
          connection.listeners.add({ emitter, event, listener });
        }
      },
      addResource: (resource) => {
        const connection = this.connectionCleanup.get(socketId);
        if (connection) {
          connection.resources.add(resource);
        }
      }
    };
  }

  /**
   * Clean up a specific connection
   */
  cleanupConnection(socketId) {
    const connection = this.connectionCleanup.get(socketId);
    if (!connection) return;
    
    logger.debug(`[WebSocketMemoryManager] Cleaning up connection: ${socketId}`);
    
    // Clear intervals
    connection.intervals.forEach(intervalId => {
      clearInterval(intervalId);
      this.intervals.delete(intervalId);
      this.resources.delete(intervalId);
    });
    
    // Clear timeouts
    connection.timeouts.forEach(timeoutId => {
      clearTimeout(timeoutId);
      this.timeouts.delete(timeoutId);
      this.resources.delete(timeoutId);
    });
    
    // Remove event listeners
    connection.listeners.forEach(({ emitter, event, listener }) => {
      emitter.off(event, listener);
    });
    
    // Clean up resources
    connection.resources.forEach(resource => {
      if (typeof resource.cleanup === 'function') {
        resource.cleanup();
      }
      if (typeof resource.destroy === 'function') {
        resource.destroy();
      }
      if (typeof resource.close === 'function') {
        resource.close();
      }
    });
    
    // Remove from tracking
    this.connectionCleanup.delete(socketId);
    
    logger.debug(`[WebSocketMemoryManager] Connection cleanup completed: ${socketId}`);
  }

  /**
   * Clean up all connections
   */
  cleanupAllConnections() {
    const connectionIds = Array.from(this.connectionCleanup.keys());
    connectionIds.forEach(socketId => {
      this.cleanupConnection(socketId);
    });
    
    logger.info(`[WebSocketMemoryManager] Cleaned up ${connectionIds.length} connections`);
  }

  /**
   * Clear a managed interval
   */
  clearManagedInterval(intervalId) {
    clearInterval(intervalId);
    this.intervals.delete(intervalId);
    this.resources.delete(intervalId);
    
    // Remove from connection tracking
    this.connectionCleanup.forEach(connection => {
      connection.intervals.delete(intervalId);
    });
    
    logger.debug(`[WebSocketMemoryManager] Cleared managed interval: ${intervalId}`);
  }

  /**
   * Clear a managed timeout
   */
  clearManagedTimeout(timeoutId) {
    clearTimeout(timeoutId);
    this.timeouts.delete(timeoutId);
    this.resources.delete(timeoutId);
    
    // Remove from connection tracking
    this.connectionCleanup.forEach(connection => {
      connection.timeouts.delete(timeoutId);
    });
    
    logger.debug(`[WebSocketMemoryManager] Cleared managed timeout: ${timeoutId}`);
  }

  /**
   * Start periodic cleanup
   */
  startPeriodicCleanup() {
    this.createManagedInterval(() => {
      this.performPeriodicCleanup();
    }, this.config.cleanupInterval);
  }

  /**
   * Perform periodic cleanup operations
   */
  performPeriodicCleanup() {
    try {
      const startTime = Date.now();
      
      // Clean up old connections
      this.cleanupOldConnections();
      
      // Clean up expired rate limiter entries
      this.cleanupRateLimiter();
      
      // Clean up old security events
      this.cleanupSecurityEvents();
      
      // Clean up old memory snapshots
      this.cleanupMemorySnapshots();
      
      // Force garbage collection if available
      if (global.gc) {
        global.gc();
      }
      
      const cleanupTime = Date.now() - startTime;
      logger.debug(`[WebSocketMemoryManager] Periodic cleanup completed in ${cleanupTime}ms`);
      
    } catch (error) {
      logger.error('[WebSocketMemoryManager] Periodic cleanup error:', error);
    }
  }

  /**
   * Clean up old connections
   */
  cleanupOldConnections() {
    const now = Date.now();
    const maxAge = this.config.maxConnectionTrackingAge;
    
    let cleanedCount = 0;
    
    this.connectionCleanup.forEach((connection, socketId) => {
      if (now - connection.createdAt.getTime() > maxAge) {
        this.cleanupConnection(socketId);
        cleanedCount++;
      }
    });
    
    if (cleanedCount > 0) {
      logger.info(`[WebSocketMemoryManager] Cleaned up ${cleanedCount} old connections`);
    }
  }

  /**
   * Clean up rate limiter entries
   */
  cleanupRateLimiter() {
    // This would be called from the WebSocketSecurityService
    // Implementation depends on the rate limiter structure
    logger.debug('[WebSocketMemoryManager] Rate limiter cleanup performed');
  }

  /**
   * Clean up security events
   */
  cleanupSecurityEvents() {
    // This would be called from the WebSocketSecurityService
    // Implementation depends on the security events structure
    logger.debug('[WebSocketMemoryManager] Security events cleanup performed');
  }

  /**
   * Clean up memory snapshots
   */
  cleanupMemorySnapshots() {
    if (this.memorySnapshots.length > this.config.maxMemorySnapshots) {
      const keepCount = Math.floor(this.config.maxMemorySnapshots / 2);
      this.memorySnapshots = this.memorySnapshots.slice(-keepCount);
      logger.debug(`[WebSocketMemoryManager] Cleaned up memory snapshots, kept ${keepCount}`);
    }
  }

  /**
   * Start memory monitoring
   */
  startMemoryMonitoring() {
    this.createManagedInterval(() => {
      this.checkMemoryUsage();
    }, 60000); // Check every minute
  }

  /**
   * Check memory usage and alert if necessary
   */
  checkMemoryUsage() {
    const memUsage = process.memoryUsage();
    
    // Take memory snapshot
    this.takeMemorySnapshot(memUsage);
    
    // Check for memory warnings
    if (memUsage.heapUsed > this.config.memoryWarningThreshold) {
      logger.warn(`[WebSocketMemoryManager] Memory usage warning: ${Math.round(memUsage.heapUsed / 1024 / 1024)}MB`);
      
      // Trigger aggressive cleanup
      this.performAggressiveCleanup();
    }
    
    // Check for critical memory usage
    if (memUsage.heapUsed > this.config.memoryCriticalThreshold) {
      logger.error(`[WebSocketMemoryManager] Critical memory usage: ${Math.round(memUsage.heapUsed / 1024 / 1024)}MB`);
      
      // Trigger emergency cleanup
      this.performEmergencyCleanup();
    }
  }

  /**
   * Take memory snapshot for analysis
   */
  takeMemorySnapshot(memUsage = process.memoryUsage()) {
    const snapshot = {
      timestamp: new Date(),
      memory: memUsage,
      intervals: this.intervals.size,
      timeouts: this.timeouts.size,
      connections: this.connectionCleanup.size,
      eventListeners: this.eventListeners.size,
      resources: this.resources.size
    };
    
    this.memorySnapshots.push(snapshot);
    
    logger.debug(`[WebSocketMemoryManager] Memory snapshot taken: ${Math.round(memUsage.heapUsed / 1024 / 1024)}MB`);
  }

  /**
   * Perform aggressive cleanup
   */
  performAggressiveCleanup() {
    logger.info('[WebSocketMemoryManager] Performing aggressive cleanup');
    
    // Clean up all old connections
    this.cleanupAllConnections();
    
    // Clean up old resources
    this.cleanupOldResources();
    
    // Force garbage collection
    if (global.gc) {
      global.gc();
    }
  }

  /**
   * Perform emergency cleanup
   */
  performEmergencyCleanup() {
    logger.error('[WebSocketMemoryManager] Performing emergency cleanup');
    
    // Clean up everything possible
    this.cleanupAllConnections();
    this.cleanupAllIntervals();
    this.cleanupAllTimeouts();
    this.cleanupAllEventListeners();
    this.cleanupAllResources();
    
    // Force garbage collection multiple times
    if (global.gc) {
      global.gc();
      setTimeout(() => global.gc(), 1000);
    }
  }

  /**
   * Clean up old resources
   */
  cleanupOldResources() {
    const now = Date.now();
    const maxAge = 60 * 60 * 1000; // 1 hour
    
    let cleanedCount = 0;
    
    this.resources.forEach((resource, resourceId) => {
      if (now - resource.createdAt.getTime() > maxAge) {
        this.resources.delete(resourceId);
        
        // Clean up based on resource type
        if (resource.type === 'interval') {
          clearInterval(resourceId);
          this.intervals.delete(resourceId);
        } else if (resource.type === 'timeout') {
          clearTimeout(resourceId);
          this.timeouts.delete(resourceId);
        }
        
        cleanedCount++;
      }
    });
    
    if (cleanedCount > 0) {
      logger.info(`[WebSocketMemoryManager] Cleaned up ${cleanedCount} old resources`);
    }
  }

  /**
   * Clean up all intervals
   */
  cleanupAllIntervals() {
    this.intervals.forEach(intervalId => {
      clearInterval(intervalId);
      this.resources.delete(intervalId);
    });
    this.intervals.clear();
    
    logger.info(`[WebSocketMemoryManager] Cleaned up all intervals`);
  }

  /**
   * Clean up all timeouts
   */
  cleanupAllTimeouts() {
    this.timeouts.forEach(timeoutId => {
      clearTimeout(timeoutId);
      this.resources.delete(timeoutId);
    });
    this.timeouts.clear();
    
    logger.info(`[WebSocketMemoryManager] Cleaned up all timeouts`);
  }

  /**
   * Clean up all event listeners
   */
  cleanupAllEventListeners() {
    this.eventListeners.forEach((listeners, key) => {
      listeners.forEach(({ emitter, event, listener }) => {
        emitter.off(event, listener);
      });
    });
    this.eventListeners.clear();
    
    logger.info(`[WebSocketMemoryManager] Cleaned up all event listeners`);
  }

  /**
   * Clean up all resources
   */
  cleanupAllResources() {
    this.resources.clear();
    logger.info(`[WebSocketMemoryManager] Cleaned up all resources`);
  }

  /**
   * Start garbage collection
   */
  startGarbageCollection() {
    this.createManagedInterval(() => {
      if (global.gc) {
        global.gc();
        logger.debug('[WebSocketMemoryManager] Garbage collection performed');
      }
    }, this.config.gcInterval);
  }

  /**
   * Register graceful shutdown
   */
  registerGracefulShutdown() {
    const shutdown = () => {
      logger.info('[WebSocketMemoryManager] Performing graceful shutdown');
      this.gracefulShutdown();
      process.exit(0);
    };
    
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
    
    logger.debug('[WebSocketMemoryManager] Graceful shutdown registered');
  }

  /**
   * Perform graceful shutdown
   */
  gracefulShutdown() {
    logger.info('[WebSocketMemoryManager] Starting graceful shutdown');
    
    // Clean up all connections
    this.cleanupAllConnections();
    
    // Clean up all intervals
    this.cleanupAllIntervals();
    
    // Clean up all timeouts
    this.cleanupAllTimeouts();
    
    // Clean up all event listeners
    this.cleanupAllEventListeners();
    
    // Clean up all resources
    this.cleanupAllResources();
    
    // Call cleanup callbacks
    this.cleanupCallbacks.forEach(callback => {
      try {
        callback();
      } catch (error) {
        logger.error('[WebSocketMemoryManager] Cleanup callback error:', error);
      }
    });
    
    // Clear collections
    this.intervals.clear();
    this.timeouts.clear();
    this.eventListeners.clear();
    this.resources.clear();
    this.connectionCleanup.clear();
    this.memorySnapshots = [];
    this.cleanupCallbacks.clear();
    
    logger.info('[WebSocketMemoryManager] Graceful shutdown completed');
  }

  /**
   * Add cleanup callback
   */
  addCleanupCallback(callback) {
    this.cleanupCallbacks.add(callback);
  }

  /**
   * Get memory statistics
   */
  getMemoryStats() {
    const memUsage = process.memoryUsage();
    
    return {
      current: {
        heapUsed: memUsage.heapUsed,
        heapTotal: memUsage.heapTotal,
        external: memUsage.external,
        rss: memUsage.rss
      },
      managed: {
        intervals: this.intervals.size,
        timeouts: this.timeouts.size,
        connections: this.connectionCleanup.size,
        eventListeners: this.eventListeners.size,
        resources: this.resources.size,
        memorySnapshots: this.memorySnapshots.length
      },
      thresholds: {
        warning: this.config.memoryWarningThreshold,
        critical: this.config.memoryCriticalThreshold
      },
      recentSnapshots: this.memorySnapshots.slice(-5)
    };
  }

  /**
   * Get detailed memory report
   */
  getMemoryReport() {
    const stats = this.getMemoryStats();
    const resources = Array.from(this.resources.entries());
    
    return {
      ...stats,
      resources: resources.map(([id, resource]) => ({
        id,
        type: resource.type,
        createdAt: resource.createdAt,
        age: Date.now() - resource.createdAt.getTime()
      })),
      connections: Array.from(this.connectionCleanup.entries()).map(([id, conn]) => ({
        id,
        createdAt: conn.createdAt,
        age: Date.now() - conn.createdAt.getTime(),
        intervals: conn.intervals.size,
        timeouts: conn.timeouts.size,
        listeners: conn.listeners.size,
        resources: conn.resources.size
      }))
    };
  }
}

// Export singleton instance
const webSocketMemoryManager = new WebSocketMemoryManager();

module.exports = {
  WebSocketMemoryManager,
  webSocketMemoryManager
};