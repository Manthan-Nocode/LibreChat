const { logger } = require('@librechat/data-schemas');
const { getUserById } = require('../../models');
const RoleService = require('../../services/RoleService');
const { webSocketSecurityService } = require('../../services/WebSocketSecurityService');
const { webSocketMemoryManager } = require('../../services/WebSocketMemoryManager');
const UnifiedJWTService = require('~/services/UnifiedJWTService');

/**
 * WebSocket Budget Monitoring System
 * Provides real-time budget updates to connected clients
 */

let io = null;

// Authenticate WebSocket connection
async function authenticateSocket(socket) {
  try {
    const handshake = socket.request;
    let token = null;

    // Extract token from Authorization header
    if (handshake.headers.authorization && handshake.headers.authorization.startsWith('Bearer ')) {
      token = handshake.headers.authorization.substring(7);
    }
    // Extract token from socket auth (for client-side connections)
    else if (handshake.auth && handshake.auth.token) {
      token = handshake.auth.token;
    }

    if (!token) {
      logger.warn('[BudgetMonitor] Connection rejected: No token provided');
      socket.disconnect();
      return false;
    }

    // Use UnifiedJWTService for consistent authentication
    const decoded = await UnifiedJWTService.verifyToken(token, 'access', {
      issuer: 'librechat',
      audience: 'librechat-users'
    });
    
    if (!decoded.success) {
      logger.warn('[BudgetMonitor] Connection rejected: Invalid token', { error: decoded.error });
      socket.disconnect();
      return false;
    }
    
    // Get user from database
    const user = await getUserById(decoded.data.id, '-password -__v -totpSecret -backupCodes');
    
    if (!user) {
      logger.warn('[BudgetMonitor] Connection rejected: User not found');
      socket.disconnect();
      return false;
    }

    // Check if user has university access using RoleService
    if (!user.role || !RoleService.isRoleAtLeast(user.role, 'DEPARTMENT_ADMIN')) {
      logger.warn('[BudgetMonitor] Connection rejected: Insufficient privileges', {
        userRole: user.role,
        requiredRole: 'DEPARTMENT_ADMIN',
        userId: user._id,
        userEmail: user.email
      });
      socket.emit('auth:error', {
        message: 'Authentication error: Not a university user',
        userRole: user.role,
        requiredRole: 'DEPARTMENT_ADMIN'
      });
      socket.disconnect();
      return false;
    }

    // Attach user to socket for future use
    socket.user = user;
    logger.info(`[BudgetMonitor] User ${user.email} (${user.role}) connected successfully`);
    return true;

  } catch (error) {
    logger.error('[BudgetMonitor] Authentication error:', error.message);
    socket.disconnect();
    return false;
  }
}

// Initialize websocket server instance
function initializeBudgetMonitor(socketIO) {
  io = socketIO;
  
  logger.info('[BudgetMonitor] WebSocket budget monitoring initialized');
  
  // Track connections for memory management
  const connectionTracker = new Map();
  
  // Handle client connections for budget monitoring
  io.on('connection', async (socket) => {
    logger.debug('[BudgetMonitor] Client connection attempt:', socket.id);

    // Track connection for memory management
    const connectionData = {
      socket,
      connectedAt: new Date(),
      isAuthenticated: false,
      subscriptions: new Set(),
      intervals: new Set(),
      timeouts: new Set()
    };
    
    connectionTracker.set(socket.id, connectionData);
    
    // Track connection with memory manager
    const memoryTracker = webSocketMemoryManager.trackConnection(socket, {
      type: 'budget-monitor',
      connectedAt: new Date()
    });

    // Authenticate the connection
    const isAuthenticated = await authenticateSocket(socket);
    if (!isAuthenticated) {
      connectionTracker.delete(socket.id);
      return; // Connection already terminated by authenticateSocket
    }
    
    connectionData.isAuthenticated = true;

    logger.debug('[BudgetMonitor] Client authenticated:', socket.id);
    
    // Apply security monitoring
    webSocketSecurityService.monitorSuspiciousActivity(socket);

    // Handle budget room subscriptions
    socket.on('subscribe:budget', (data) => {
      try {
        const { department } = data;
        const user = socket.user;
        
        // SECURITY FIX: Use RoleService for proper department access validation
        if (department) {
          if (RoleService.canManageDepartment(user.role, user.department, department)) {
            socket.join(`budget:${department}`);
            socket.join(`alert:${department}`);
            connectionData.subscriptions.add(`budget:${department}`);
            connectionData.subscriptions.add(`alert:${department}`);
            logger.debug(`[BudgetMonitor] ${user.role} ${user.email} subscribed to budget:${department}`);
          } else {
            logger.warn(`[BudgetMonitor] Access denied: ${user.email} tried to access department ${department}`);
            socket.emit('subscription:error', {
              message: 'Unauthorized department access',
              department
            });
            return;
          }
        }
        
        // Role-based room subscriptions
        if (RoleService.isRoleAtLeast(user.role, 'UNIVERSITY_ADMIN')) {
          // Admin users can subscribe to global budget updates
          socket.join('budget:global');
          connectionData.subscriptions.add('budget:global');
          logger.debug(`[BudgetMonitor] ${user.role} ${user.email} subscribed to global budget updates`);
        } else if (user.department) {
          // Department-level users get their own department by default
          socket.join(`budget:${user.department}`);
          socket.join(`alert:${user.department}`);
          connectionData.subscriptions.add(`budget:${user.department}`);
          connectionData.subscriptions.add(`alert:${user.department}`);
          logger.debug(`[BudgetMonitor] ${user.role} ${user.email} auto-subscribed to department ${user.department}`);
        }
        
        socket.emit('subscription:confirmed', {
          department,
          global: user.role === 'UNIVERSITY_ADMIN',
          userRole: user.role,
          timestamp: new Date().toISOString()
        });
        
      } catch (error) {
        logger.error('[BudgetMonitor] Subscription error:', error);
        socket.emit('subscription:error', {
          message: 'Failed to subscribe to budget updates',
          error: error.message
        });
      }
    });

    // Handle unsubscription
    socket.on('unsubscribe:budget', (data) => {
      try {
        const { department } = data;
        
        if (department) {
          socket.leave(`budget:${department}`);
          socket.leave(`alert:${department}`);
          logger.debug(`[BudgetMonitor] Client ${socket.id} unsubscribed from ${department} budget`);
        }
        
        socket.leave('budget:global');
        
      } catch (error) {
        logger.error('[BudgetMonitor] Unsubscription error:', error);
      }
    });

    // Handle disconnection with enhanced cleanup
    socket.on('disconnect', (reason) => {
      const user = socket.user;
      const connectionData = connectionTracker.get(socket.id);
      
      if (user) {
        logger.info(`[BudgetMonitor] User ${user.email} (${user.role}) disconnected: ${reason}`);
      } else {
        logger.debug(`[BudgetMonitor] Client ${socket.id} disconnected: ${reason}`);
      }
      
      // Clean up connection tracking
      if (connectionData) {
        // Clear all intervals
        connectionData.intervals.forEach(intervalId => {
          webSocketMemoryManager.clearManagedInterval(intervalId);
        });
        
        // Clear all timeouts
        connectionData.timeouts.forEach(timeoutId => {
          webSocketMemoryManager.clearManagedTimeout(timeoutId);
        });
        
        // Clean up room subscriptions
        connectionData.subscriptions.forEach(room => {
          socket.leave(room);
        });
        
        connectionTracker.delete(socket.id);
      }
      
      // Clean up security service tracking
      webSocketSecurityService.cleanupConnection(socket.id);
      
      logger.debug(`[BudgetMonitor] Connection cleanup completed for ${socket.id}`);
    });
  });
}

// Emit budget update to specific room
function emitBudgetUpdate(room, data) {
  if (!io) {
    logger.warn('[BudgetMonitor] WebSocket not initialized, cannot emit budget update');
    return;
  }
  
  try {
    io.to(room).emit('budget:update', {
      ...data,
      timestamp: data.timestamp || new Date().toISOString()
    });
    
    logger.debug(`[BudgetMonitor] Budget update emitted to room: ${room}`, {
      department: data.department,
      spent: data.spent?.total,
      remaining: data.remaining?.total
    });
    
  } catch (error) {
    logger.error('[BudgetMonitor] Failed to emit budget update:', error);
  }
}

// Emit budget alert to specific room
function emitBudgetAlert(room, alertData) {
  if (!io) {
    logger.warn('[BudgetMonitor] WebSocket not initialized, cannot emit budget alert');
    return;
  }
  
  try {
    io.to(room).emit('budget:alert', {
      ...alertData,
      timestamp: alertData.timestamp || new Date().toISOString()
    });
    
    logger.warn(`[BudgetMonitor] Budget alert emitted to room: ${room}`, {
      type: alertData.type,
      department: alertData.department,
      percentage: alertData.percentage
    });
    
  } catch (error) {
    logger.error('[BudgetMonitor] Failed to emit budget alert:', error);
  }
}

// Emit budget status to all connected clients
function broadcastBudgetStatus(statusData) {
  if (!io) {
    logger.warn('[BudgetMonitor] WebSocket not initialized, cannot broadcast budget status');
    return;
  }
  
  try {
    io.emit('budget:status', {
      ...statusData,
      timestamp: new Date().toISOString()
    });
    
    logger.debug('[BudgetMonitor] Budget status broadcasted to all clients');
    
  } catch (error) {
    logger.error('[BudgetMonitor] Failed to broadcast budget status:', error);
  }
}

// Get current socket connection stats
function getBudgetMonitorStats() {
  if (!io) {
    return { connected: 0, rooms: [] };
  }
  
  const sockets = io.sockets.sockets;
  const connectedCount = sockets.size;
  
  // Get room information
  const rooms = [];
  for (const [roomName, room] of io.sockets.adapter.rooms) {
    if (roomName.startsWith('budget:') || roomName.startsWith('alert:')) {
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

// Check if websockets are ready
function isBudgetMonitorReady() {
  return io !== null;
}

module.exports = {
  initializeBudgetMonitor,
  emitBudgetUpdate,
  emitBudgetAlert,
  broadcastBudgetStatus,
  getBudgetMonitorStats,
  isBudgetMonitorReady
};