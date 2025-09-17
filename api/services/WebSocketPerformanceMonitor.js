const { logger } = require('@librechat/data-schemas');
const { getPerformanceMonitoringService } = require('../services/PerformanceMonitoringService');

/**
 * WebSocket Performance Monitoring Service
 * Provides comprehensive performance monitoring for WebSocket connections and operations
 */

class WebSocketPerformanceMonitor {
  constructor() {
    this.connectionMetrics = new Map();
    this.messageMetrics = new Map();
    this.roomMetrics = new Map();
    this.eventMetrics = new Map();
    
    this.config = {
      maxMetricsHistory: 1000,
      monitoringInterval: 60000, // 1 minute
      connectionTimeout: 30000, // 30 seconds
      messageSizeThreshold: 1024 * 1024, // 1MB
      slowMessageThreshold: 1000, // 1 second
      enableDetailedProfiling: true,
      enableRealtimeMonitoring: true
    };
    
    this.performanceStats = {
      totalConnections: 0,
      activeConnections: 0,
      totalMessages: 0,
      averageMessageSize: 0,
      averageResponseTime: 0,
      errorRate: 0,
      roomActivity: new Map()
    };
    
    this.initializeWebSocketPerformanceMonitoring();
  }
  
  /**
   * Initialize WebSocket performance monitoring
   */
  initializeWebSocketPerformanceMonitoring() {
    // Start periodic metrics collection
    this.startMetricsCollection();
    
    // Start performance analysis
    this.startPerformanceAnalysis();
    
    logger.info('[WebSocketPerformanceMonitor] WebSocket performance monitoring initialized');
  }
  
  /**
   * Start metrics collection
   */
  startMetricsCollection() {
    setInterval(() => {
      this.collectConnectionMetrics();
      this.collectMessageMetrics();
      this.collectRoomMetrics();
      this.updatePerformanceStats();
    }, this.config.monitoringInterval);
  }
  
  /**
   * Start performance analysis
   */
  startPerformanceAnalysis() {
    setInterval(() => {
      this.analyzePerformancePatterns();
      this.checkPerformanceThresholds();
    }, this.config.monitoringInterval * 2); // Every 2 minutes
  }
  
  /**
   * Track new WebSocket connection
   */
  trackConnection(socket) {
    const connectionId = socket.id;
    const performanceService = getPerformanceMonitoringService();
    
    const connectionMetric = {
      id: connectionId,
      socketId: connectionId,
      connectedAt: Date.now(),
      userId: socket.user?._id,
      userRole: socket.user?.role,
      department: socket.user?.department,
      ip: this.getClientIP(socket),
      userAgent: socket.request?.headers['user-agent'],
      messagesSent: 0,
      messagesReceived: 0,
      bytesSent: 0,
      bytesReceived: 0,
      errors: 0,
      rooms: new Set(),
      events: new Map(),
      lastActivity: Date.now(),
      disconnected: false,
      disconnectReason: null
    };
    
    this.connectionMetrics.set(connectionId, connectionMetric);
    
    // Record connection metric
    performanceService.recordWebSocketMetric('connection', connectionId, {
      action: 'connect',
      userId: socket.user?._id,
      userRole: socket.user?.role
    });
    
    // Update stats
    this.performanceStats.totalConnections++;
    this.performanceStats.activeConnections++;
    
    logger.debug(`[WebSocketPerformanceMonitor] Tracking connection: ${connectionId}`);
  }
  
  /**
   * Track WebSocket disconnection
   */
  trackDisconnection(socket, reason) {
    const connectionId = socket.id;
    const connectionMetric = this.connectionMetrics.get(connectionId);
    
    if (!connectionMetric) return;
    
    const performanceService = getPerformanceMonitoringService();
    const duration = Date.now() - connectionMetric.connectedAt;
    
    // Update connection metric
    connectionMetric.disconnected = true;
    connectionMetric.disconnectReason = reason;
    connectionMetric.duration = duration;
    
    // Record disconnection metric
    performanceService.recordWebSocketMetric('connection', connectionId, {
      action: 'disconnect',
      reason,
      duration,
      messagesSent: connectionMetric.messagesSent,
      messagesReceived: connectionMetric.messagesReceived,
      bytesSent: connectionMetric.bytesSent,
      bytesReceived: connectionMetric.bytesReceived,
      errors: connectionMetric.errors
    });
    
    // Update stats
    this.performanceStats.activeConnections--;
    
    logger.debug(`[WebSocketPerformanceMonitor] Connection disconnected: ${connectionId}, duration: ${duration}ms`);
  }
  
  /**
   * Track WebSocket message
   */
  trackMessage(socket, event, data, direction = 'received') {
    const connectionId = socket.id;
    const connectionMetric = this.connectionMetrics.get(connectionId);
    
    if (!connectionMetric) return;
    
    const performanceService = getPerformanceMonitoringService();
    const messageSize = this.calculateMessageSize(data);
    const timestamp = Date.now();
    
    // Create message metric
    const messageMetric = {
      id: `${connectionId}_${timestamp}_${Math.random()}`,
      connectionId,
      event,
      direction,
      size: messageSize,
      timestamp,
      processingTime: 0,
      error: null
    };
    
    this.messageMetrics.set(messageMetric.id, messageMetric);
    
    // Update connection metric
    if (direction === 'sent') {
      connectionMetric.messagesSent++;
      connectionMetric.bytesSent += messageSize;
    } else {
      connectionMetric.messagesReceived++;
      connectionMetric.bytesReceived += messageSize;
    }
    
    connectionMetric.lastActivity = timestamp;
    
    // Track event
    this.trackEvent(socket, event, messageSize, direction);
    
    // Record message metric
    performanceService.recordWebSocketMetric('message', connectionId, {
      event,
      direction,
      size: messageSize
    });
    
    // Update stats
    this.performanceStats.totalMessages++;
    
    // Monitor large messages
    if (messageSize > this.config.messageSizeThreshold) {
      performanceService.recordCustomMetric('large_websocket_message', messageSize, {
        connectionId,
        event,
        direction,
        threshold: this.config.messageSizeThreshold
      });
    }
    
    return {
      metric: messageMetric,
      complete: (processingTime, error = null) => {
        messageMetric.processingTime = processingTime;
        messageMetric.error = error;
        
        // Monitor slow messages
        if (processingTime > this.config.slowMessageThreshold) {
          performanceService.recordCustomMetric('slow_websocket_message', processingTime, {
            connectionId,
            event,
            direction,
            threshold: this.config.slowMessageThreshold
          });
        }
      }
    };
  }
  
  /**
   * Track WebSocket room activity
   */
  trackRoomActivity(socket, room, action) {
    const connectionId = socket.id;
    const connectionMetric = this.connectionMetrics.get(connectionId);
    
    if (!connectionMetric) return;
    
    const performanceService = getPerformanceMonitoringService();
    const timestamp = Date.now();
    
    // Update connection metric
    if (action === 'join') {
      connectionMetric.rooms.add(room);
    } else if (action === 'leave') {
      connectionMetric.rooms.delete(room);
    }
    
    // Track room metric
    const roomKey = `${room}_${action}`;
    if (!this.roomMetrics.has(roomKey)) {
      this.roomMetrics.set(roomKey, []);
    }
    
    this.roomMetrics.get(roomKey).push({
      connectionId,
      action,
      timestamp,
      userId: socket.user?._id,
      userRole: socket.user?.role
    });
    
    // Record room activity metric
    performanceService.recordWebSocketMetric('room', connectionId, {
      room,
      action
    });
    
    // Update room activity stats
    if (!this.performanceStats.roomActivity.has(room)) {
      this.performanceStats.roomActivity.set(room, {
        joins: 0,
        leaves: 0,
        activeUsers: 0
      });
    }
    
    const roomActivity = this.performanceStats.roomActivity.get(room);
    if (action === 'join') {
      roomActivity.joins++;
      roomActivity.activeUsers++;
    } else if (action === 'leave') {
      roomActivity.leaves++;
      roomActivity.activeUsers--;
    }
  }
  
  /**
   * Track WebSocket event
   */
  trackEvent(socket, event, size, direction) {
    const connectionId = socket.id;
    const connectionMetric = this.connectionMetrics.get(connectionId);
    
    if (!connectionMetric) return;
    
    const eventKey = `${event}_${direction}`;
    if (!connectionMetric.events.has(eventKey)) {
      connectionMetric.events.set(eventKey, {
        count: 0,
        totalSize: 0,
        lastTimestamp: 0
      });
    }
    
    const eventMetric = connectionMetric.events.get(eventKey);
    eventMetric.count++;
    eventMetric.totalSize += size;
    eventMetric.lastTimestamp = Date.now();
    
    // Track global event metrics
    if (!this.eventMetrics.has(eventKey)) {
      this.eventMetrics.set(eventKey, []);
    }
    
    this.eventMetrics.get(eventKey).push({
      connectionId,
      size,
      timestamp: Date.now(),
      userId: socket.user?._id,
      userRole: socket.user?.role
    });
  }
  
  /**
   * Track WebSocket error
   */
  trackError(socket, error, context = {}) {
    const connectionId = socket.id;
    const connectionMetric = this.connectionMetrics.get(connectionId);
    
    if (!connectionMetric) return;
    
    const performanceService = getPerformanceMonitoringService();
    
    // Update connection metric
    connectionMetric.errors++;
    
    // Record error metric
    performanceService.recordWebSocketMetric('error', connectionId, {
      error: error.message,
      stack: error.stack,
      context
    });
  }
  
  /**
   * Collect connection metrics
   */
  collectConnectionMetrics() {
    const performanceService = getPerformanceMonitoringService();
    const now = Date.now();
    
    // Clean up old connection metrics
    for (const [connectionId, metric] of this.connectionMetrics) {
      if (metric.disconnected && now - metric.connectedAt > 24 * 60 * 60 * 1000) {
        this.connectionMetrics.delete(connectionId);
      }
    }
    
    // Record connection stats
    performanceService.recordCustomMetric('websocket_connections', this.performanceStats.activeConnections, {
      totalConnections: this.performanceStats.totalConnections
    });
  }
  
  /**
   * Collect message metrics
   */
  collectMessageMetrics() {
    const performanceService = getPerformanceMonitoringService();
    const now = Date.now();
    
    // Clean up old message metrics
    for (const [messageId, metric] of this.messageMetrics) {
      if (now - metric.timestamp > 60 * 60 * 1000) { // 1 hour
        this.messageMetrics.delete(messageId);
      }
    }
    
    // Calculate average message size
    let totalSize = 0;
    let messageCount = 0;
    
    for (const metric of this.messageMetrics.values()) {
      totalSize += metric.size;
      messageCount++;
    }
    
    const averageMessageSize = messageCount > 0 ? totalSize / messageCount : 0;
    
    // Update stats
    this.performanceStats.averageMessageSize = averageMessageSize;
    
    // Record message stats
    performanceService.recordCustomMetric('websocket_message_size', averageMessageSize, {
      totalMessages: messageCount
    });
  }
  
  /**
   * Collect room metrics
   */
  collectRoomMetrics() {
    const performanceService = getPerformanceMonitoringService();
    const now = Date.now();
    
    // Clean up old room metrics
    for (const [roomKey, metrics] of this.roomMetrics) {
      const recentMetrics = metrics.filter(m => now - m.timestamp < 60 * 60 * 1000); // 1 hour
      if (recentMetrics.length === 0) {
        this.roomMetrics.delete(roomKey);
      } else {
        this.roomMetrics.set(roomKey, recentMetrics);
      }
    }
    
    // Record room activity stats
    for (const [room, activity] of this.performanceStats.roomActivity) {
      performanceService.recordCustomMetric('websocket_room_activity', activity.activeUsers, {
        room,
        joins: activity.joins,
        leaves: activity.leaves
      });
    }
  }
  
  /**
   * Update performance statistics
   */
  updatePerformanceStats() {
    const now = Date.now();
    let totalResponseTime = 0;
    let responseTimeCount = 0;
    let totalErrors = 0;
    
    // Calculate from message metrics
    for (const metric of this.messageMetrics.values()) {
      if (metric.processingTime > 0) {
        totalResponseTime += metric.processingTime;
        responseTimeCount++;
      }
      if (metric.error) {
        totalErrors++;
      }
    }
    
    // Update stats
    this.performanceStats.averageResponseTime = responseTimeCount > 0 ? totalResponseTime / responseTimeCount : 0;
    this.performanceStats.errorRate = this.messageMetrics.size > 0 ? (totalErrors / this.messageMetrics.size) * 100 : 0;
  }
  
  /**
   * Analyze performance patterns
   */
  analyzePerformancePatterns() {
    const performanceService = getPerformanceMonitoringService();
    
    // Analyze connection patterns
    this.analyzeConnectionPatterns();
    
    // Analyze message patterns
    this.analyzeMessagePatterns();
    
    // Analyze room patterns
    this.analyzeRoomPatterns();
  }
  
  /**
   * Analyze connection patterns
   */
  analyzeConnectionPatterns() {
    const performanceService = getPerformanceMonitoringService();
    const now = Date.now();
    const recentConnections = Array.from(this.connectionMetrics.values()).filter(
      conn => conn.connectedAt > now - 60 * 60 * 1000 // Last hour
    );
    
    // Calculate connection duration statistics
    const durations = recentConnections
      .filter(conn => conn.disconnected)
      .map(conn => conn.duration);
    
    if (durations.length > 0) {
      const avgDuration = durations.reduce((sum, d) => sum + d, 0) / durations.length;
      performanceService.recordCustomMetric('websocket_connection_duration', avgDuration, {
        connections: durations.length
      });
    }
    
    // Calculate connection rate
    const connectionRate = recentConnections.length / (60 * 60); // connections per hour
    performanceService.recordCustomMetric('websocket_connection_rate', connectionRate);
  }
  
  /**
   * Analyze message patterns
   */
  analyzeMessagePatterns() {
    const performanceService = getPerformanceMonitoringService();
    const now = Date.now();
    const recentMessages = Array.from(this.messageMetrics.values()).filter(
      msg => msg.timestamp > now - 60 * 60 * 1000 // Last hour
    );
    
    // Analyze message frequency by event
    const eventFrequency = new Map();
    for (const message of recentMessages) {
      const key = `${message.event}_${message.direction}`;
      eventFrequency.set(key, (eventFrequency.get(key) || 0) + 1);
    }
    
    // Record most frequent events
    const topEvents = Array.from(eventFrequency.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    
    for (const [event, count] of topEvents) {
      performanceService.recordCustomMetric('websocket_event_frequency', count, {
        event
      });
    }
  }
  
  /**
   * Analyze room patterns
   */
  analyzeRoomPatterns() {
    const performanceService = getPerformanceMonitoringService();
    
    // Analyze room popularity
    const roomPopularity = new Map();
    for (const [room, activity] of this.performanceStats.roomActivity) {
      roomPopularity.set(room, activity.activeUsers);
    }
    
    const popularRooms = Array.from(roomPopularity.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    
    for (const [room, activeUsers] of popularRooms) {
      performanceService.recordCustomMetric('websocket_room_popularity', activeUsers, {
        room
      });
    }
  }
  
  /**
   * Check performance thresholds
   */
  checkPerformanceThresholds() {
    const performanceService = getPerformanceMonitoringService();
    
    // Check connection thresholds
    if (this.performanceStats.activeConnections > 1000) {
      performanceService.recordCustomMetric('websocket_connection_warning', this.performanceStats.activeConnections, {
        threshold: 1000,
        type: 'high_connections'
      });
    }
    
    // Check error rate thresholds
    if (this.performanceStats.errorRate > 5) {
      performanceService.recordCustomMetric('websocket_error_warning', this.performanceStats.errorRate, {
        threshold: 5,
        type: 'high_error_rate'
      });
    }
    
    // Check message size thresholds
    if (this.performanceStats.averageMessageSize > 1024 * 1024) {
      performanceService.recordCustomMetric('websocket_message_size_warning', this.performanceStats.averageMessageSize, {
        threshold: 1024 * 1024,
        type: 'large_messages'
      });
    }
  }
  
  /**
   * Get performance report
   */
  getPerformanceReport() {
    const now = Date.now();
    const report = {
      timestamp: new Date(),
      summary: {
        ...this.performanceStats,
        roomActivity: Object.fromEntries(this.performanceStats.roomActivity)
      },
      connections: {
        total: this.connectionMetrics.size,
        active: this.performanceStats.activeConnections,
        averageDuration: this.calculateAverageConnectionDuration()
      },
      messages: {
        total: this.messageMetrics.size,
        averageSize: this.performanceStats.averageMessageSize,
        averageResponseTime: this.performanceStats.averageResponseTime,
        errorRate: this.performanceStats.errorRate
      },
      rooms: {
        total: this.roomMetrics.size,
        mostActive: this.getMostActiveRooms(),
        activityDistribution: this.getRoomActivityDistribution()
      },
      events: {
        topEvents: this.getTopEvents(),
        eventDistribution: this.getEventDistribution()
      }
    };
    
    return report;
  }
  
  /**
   * Calculate average connection duration
   */
  calculateAverageConnectionDuration() {
    const disconnectedConnections = Array.from(this.connectionMetrics.values())
      .filter(conn => conn.disconnected);
    
    if (disconnectedConnections.length === 0) return 0;
    
    const totalDuration = disconnectedConnections.reduce((sum, conn) => sum + conn.duration, 0);
    return totalDuration / disconnectedConnections.length;
  }
  
  /**
   * Get most active rooms
   */
  getMostActiveRooms() {
    return Array.from(this.performanceStats.roomActivity.entries())
      .sort((a, b) => b[1].activeUsers - a[1].activeUsers)
      .slice(0, 10)
      .map(([room, activity]) => ({
        room,
        activeUsers: activity.activeUsers,
        joins: activity.joins,
        leaves: activity.leaves
      }));
  }
  
  /**
   * Get room activity distribution
   */
  getRoomActivityDistribution() {
    const distribution = new Map();
    
    for (const [room, activity] of this.performanceStats.roomActivity) {
      const activityLevel = activity.activeUsers > 10 ? 'high' : 
                           activity.activeUsers > 5 ? 'medium' : 'low';
      
      distribution.set(activityLevel, (distribution.get(activityLevel) || 0) + 1);
    }
    
    return Object.fromEntries(distribution);
  }
  
  /**
   * Get top events
   */
  getTopEvents() {
    const eventCounts = new Map();
    
    for (const [eventKey, events] of this.eventMetrics) {
      eventCounts.set(eventKey, events.length);
    }
    
    return Array.from(eventCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([event, count]) => ({ event, count }));
  }
  
  /**
   * Get event distribution
   */
  getEventDistribution() {
    const distribution = {
      sent: 0,
      received: 0
    };
    
    for (const [eventKey, events] of this.eventMetrics) {
      const direction = eventKey.split('_')[1];
      if (direction === 'sent') {
        distribution.sent += events.length;
      } else {
        distribution.received += events.length;
      }
    }
    
    return distribution;
  }
  
  /**
   * Get connection details
   */
  getConnectionDetails(connectionId) {
    return this.connectionMetrics.get(connectionId);
  }
  
  /**
   * Get room details
   */
  getRoomDetails(room) {
    const roomActivities = [];
    
    for (const [roomKey, activities] of this.roomMetrics) {
      if (roomKey.startsWith(`${room}_`)) {
        roomActivities.push(...activities);
      }
    }
    
    return {
      room,
      activities: roomActivities,
      activity: this.performanceStats.roomActivity.get(room) || {
        joins: 0,
        leaves: 0,
        activeUsers: 0
      }
    };
  }
  
  /**
   * Calculate message size
   */
  calculateMessageSize(data) {
    if (typeof data === 'string') {
      return Buffer.byteLength(data, 'utf8');
    } else if (typeof data === 'object') {
      return Buffer.byteLength(JSON.stringify(data), 'utf8');
    } else {
      return Buffer.byteLength(String(data), 'utf8');
    }
  }
  
  /**
   * Get client IP address
   */
  getClientIP(socket) {
    return socket.request?.headers['x-forwarded-for'] || 
           socket.request?.headers['x-real-ip'] || 
           socket.request?.connection?.remoteAddress || 
           socket.request?.socket?.remoteAddress || 
           'unknown';
  }
  
  /**
   * Clean up old metrics
   */
  cleanup() {
    const now = Date.now();
    const cutoffTime = now - 24 * 60 * 60 * 1000; // 24 hours
    
    // Clean up connection metrics
    for (const [connectionId, metric] of this.connectionMetrics) {
      if (metric.disconnected && metric.connectedAt < cutoffTime) {
        this.connectionMetrics.delete(connectionId);
      }
    }
    
    // Clean up message metrics
    for (const [messageId, metric] of this.messageMetrics) {
      if (metric.timestamp < cutoffTime) {
        this.messageMetrics.delete(messageId);
      }
    }
    
    // Clean up room metrics
    for (const [roomKey, metrics] of this.roomMetrics) {
      const recentMetrics = metrics.filter(m => m.timestamp > cutoffTime);
      if (recentMetrics.length === 0) {
        this.roomMetrics.delete(roomKey);
      } else {
        this.roomMetrics.set(roomKey, recentMetrics);
      }
    }
    
    // Clean up event metrics
    for (const [eventKey, metrics] of this.eventMetrics) {
      const recentMetrics = metrics.filter(m => m.timestamp > cutoffTime);
      if (recentMetrics.length === 0) {
        this.eventMetrics.delete(eventKey);
      } else {
        this.eventMetrics.set(eventKey, recentMetrics);
      }
    }
    
    logger.info('[WebSocketPerformanceMonitor] Cleanup completed');
  }
}

// Singleton instance
let webSocketPerformanceMonitorInstance = null;

/**
 * Get WebSocket performance monitor instance
 */
function getWebSocketPerformanceMonitor() {
  if (!webSocketPerformanceMonitorInstance) {
    webSocketPerformanceMonitorInstance = new WebSocketPerformanceMonitor();
  }
  return webSocketPerformanceMonitorInstance;
}

module.exports = {
  WebSocketPerformanceMonitor,
  getWebSocketPerformanceMonitor
};