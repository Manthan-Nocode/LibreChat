const { logger } = require('@librechat/data-schemas');
const APITrackingService = require('../../services/APITrackingService');
const { getSystemMetricsService } = require('../../services/SystemMetricsService');
const passport = require('passport');
const { WebSocketMemoryManager } = require('../../services/WebSocketMemoryManager');
const webSocketMemoryManager = new WebSocketMemoryManager();

/**
 * WebSocket API Monitoring System
 * Provides real-time API usage updates to connected clients
 */

let io = null;

// Initialize websocket server instance for API monitoring
function initializeAPIMonitor(socketIO) {
  io = socketIO;
  
  // Initialize system metrics service
  const systemMetricsService = getSystemMetricsService();
  monitoringState.systemMetricsService = systemMetricsService;
  
  logger.info('[APIMonitor] WebSocket API monitoring initialized');
  
  // Handle client connections for API monitoring
  io.on('connection', (socket) => {
    logger.debug('[APIMonitor] Client connected:', socket.id);

    // Handle API monitoring room subscriptions
    socket.on('subscribe:api-monitoring', (data) => {
      try {
        const { department, userId, userRole, monitoringTypes } = data;
        
        // Join department-specific room for API monitoring
        if (department) {
          socket.join(`api-monitoring:${department}`);
          logger.debug(`[APIMonitor] Client ${socket.id} subscribed to api-monitoring:${department}`);
        }
        
        // Admin users can subscribe to global API monitoring
        if (userRole === 'UNIVERSITY_ADMIN' || userRole === 'SUPER_ADMIN') {
          socket.join('api-monitoring:global');
          logger.debug(`[APIMonitor] Admin ${socket.id} subscribed to global API monitoring`);
        }
        
        // Subscribe to specific monitoring types (real-time, analytics, errors)
        if (monitoringTypes && Array.isArray(monitoringTypes)) {
          monitoringTypes.forEach(type => {
            socket.join(`api-monitoring:${type}`);
            logger.debug(`[APIMonitor] Client ${socket.id} subscribed to ${type} monitoring`);
          });
        }
        
        socket.emit('api-monitoring:subscription-confirmed', {
          department,
          global: userRole === 'UNIVERSITY_ADMIN' || userRole === 'SUPER_ADMIN',
          monitoringTypes,
          timestamp: new Date().toISOString()
        });
        
      } catch (error) {
        logger.error('[APIMonitor] Subscription error:', error);
        socket.emit('api-monitoring:subscription-error', {
          message: 'Failed to subscribe to API monitoring updates',
          error: error.message
        });
      }
    });

    // Handle unsubscription
    socket.on('unsubscribe:api-monitoring', (data) => {
      try {
        const { department } = data;
        
        if (department) {
          socket.leave(`api-monitoring:${department}`);
          logger.debug(`[APIMonitor] Client ${socket.id} unsubscribed from ${department} API monitoring`);
        }
        
        socket.leave('api-monitoring:global');
        socket.leave('api-monitoring:real-time');
        socket.leave('api-monitoring:analytics');
        socket.leave('api-monitoring:errors');
        
      } catch (error) {
        logger.error('[APIMonitor] Unsubscription error:', error);
      }
    });

    // Handle real-time stats requests
    socket.on('api-monitoring:get-real-time-stats', async () => {
      try {
        const stats = await APITrackingService.getRealTimeStats();
        socket.emit('api-monitoring:real-time-stats', {
          ...stats,
          timestamp: new Date().toISOString()
        });
      } catch (error) {
        logger.error('[APIMonitor] Error fetching real-time stats:', error);
        socket.emit('api-monitoring:error', {
          type: 'real-time-stats',
          message: 'Failed to fetch real-time statistics',
          error: error.message
        });
      }
    });

    // Handle disconnection
    socket.on('disconnect', () => {
      logger.debug(`[APIMonitor] Client ${socket.id} disconnected`);
    });
  });
}

// Emit real-time API usage update to specific room
function emitAPIUsageUpdate(room, usageData) {
  if (!io) {
    logger.warn('[APIMonitor] WebSocket not initialized, cannot emit API usage update');
    return;
  }
  
  try {
    io.to(room).emit('api-monitoring:usage-update', {
      ...usageData,
      timestamp: usageData.timestamp || new Date().toISOString()
    });
    
    logger.debug(`[APIMonitor] API usage update emitted to room: ${room}`, {
      endpoint: usageData.endpoint,
      method: usageData.method,
      responseTime: usageData.responseTime,
      statusCode: usageData.statusCode
    });
    
  } catch (error) {
    logger.error('[APIMonitor] Failed to emit API usage update:', error);
  }
}

// Emit API error alert to specific room
function emitAPIErrorAlert(room, errorData) {
  if (!io) {
    logger.warn('[APIMonitor] WebSocket not initialized, cannot emit API error alert');
    return;
  }
  
  try {
    io.to(room).emit('api-monitoring:error-alert', {
      ...errorData,
      timestamp: errorData.timestamp || new Date().toISOString()
    });
    
    logger.warn(`[APIMonitor] API error alert emitted to room: ${room}`, {
      endpoint: errorData.endpoint,
      statusCode: errorData.statusCode,
      errorMessage: errorData.errorMessage
    });
    
  } catch (error) {
    logger.error('[APIMonitor] Failed to emit API error alert:', error);
  }
}

// Emit analytics update to all subscribed clients
function emitAnalyticsUpdate(analyticsData) {
  if (!io) {
    logger.warn('[APIMonitor] WebSocket not initialized, cannot emit analytics update');
    return;
  }
  
  try {
    io.to('api-monitoring:analytics').emit('api-monitoring:analytics-update', {
      ...analyticsData,
      timestamp: new Date().toISOString()
    });
    
    logger.debug('[APIMonitor] Analytics update emitted to analytics subscribers');
    
  } catch (error) {
    logger.error('[APIMonitor] Failed to emit analytics update:', error);
  }
}

// Emit real-time stats to all connected clients
function broadcastRealTimeStats(statsData) {
  if (!io) {
    logger.warn('[APIMonitor] WebSocket not initialized, cannot broadcast real-time stats');
    return;
  }
  
  try {
    io.to('api-monitoring:real-time').emit('api-monitoring:real-time-stats', {
      ...statsData,
      timestamp: new Date().toISOString()
    });
    
    logger.debug('[APIMonitor] Real-time stats broadcasted to subscribers');
    
  } catch (error) {
    logger.error('[APIMonitor] Failed to broadcast real-time stats:', error);
  }
}

// Get current socket connection stats for API monitoring
function getAPIMonitorStats() {
  if (!io) {
    return { connected: 0, rooms: [] };
  }
  
  const sockets = io.sockets.sockets;
  const connectedCount = sockets.size;
  
  // Get room information
  const rooms = [];
  for (const [roomName, room] of io.sockets.adapter.rooms) {
    if (roomName.startsWith('api-monitoring:')) {
      rooms.push({
        name: roomName,
        clients: room.size
      });
    }
  }
  
  return {
    connected: connectedCount,
    rooms: rooms
  };
}

// Check if API monitoring websockets are ready
function isAPIMonitorReady() {
  return io !== null;
}

// Middleware integration - call this when API usage is logged
function notifyAPIUsage(usageData) {
  if (!io) return;
  
  const { department, userRole, success, statusCode, responseTime } = usageData;
  
  // Emit to department-specific room
  if (department) {
    emitAPIUsageUpdate(`api-monitoring:${department}`, usageData);
  }
  
  // Emit to global room for admins
  emitAPIUsageUpdate('api-monitoring:global', usageData);
  
  // Emit to real-time monitoring room
  emitAPIUsageUpdate('api-monitoring:real-time', usageData);
  
  // If it's an error, emit error alert
  if (!success || statusCode >= 400) {
    const errorRoom = department ? `api-monitoring:${department}` : 'api-monitoring:global';
    emitAPIErrorAlert(errorRoom, {
      ...usageData,
      type: 'api-error',
      severity: statusCode >= 500 ? 'high' : 'medium'
    });
    emitAPIErrorAlert('api-monitoring:errors', usageData);
  }
}

// Periodic stats broadcaster (call this from a scheduled job)
async function broadcastPeriodicStats() {
  if (!io) return;
  
  try {
    const stats = await APITrackingService.getRealTimeStats();
    broadcastRealTimeStats(stats);
  } catch (error) {
    logger.error('[APIMonitor] Error broadcasting periodic stats:', error);
  }
}

module.exports = {
  initializeAPIMonitor,
  emitAPIUsageUpdate,
  emitAPIErrorAlert,
  emitAnalyticsUpdate,
  broadcastRealTimeStats,
  getAPIMonitorStats,
  isAPIMonitorReady,
  notifyAPIUsage,
  broadcastPeriodicStats
};