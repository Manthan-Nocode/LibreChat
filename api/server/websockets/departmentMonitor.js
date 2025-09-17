const { logger } = require('@librechat/data-schemas');
const { getUserById } = require('../../models');
const RoleService = require('../../services/RoleService');
const { webSocketSecurityService } = require('../../services/WebSocketSecurityService');
const { webSocketMemoryManager } = require('../../services/WebSocketMemoryManager');
const UnifiedJWTService = require('~/services/UnifiedJWTService');

/**
 * WebSocket Department Status Monitoring System
 * Provides real-time department status updates to connected clients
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
      logger.warn('[DepartmentMonitor] Connection rejected: No token provided');
      socket.disconnect();
      return false;
    }

    // Use UnifiedJWTService for consistent authentication
    const decoded = await UnifiedJWTService.verifyToken(token, 'access', {
      issuer: 'librechat',
      audience: 'librechat-users'
    });
    
    if (!decoded.success) {
      logger.warn('[DepartmentMonitor] Connection rejected: Invalid token', { error: decoded.error });
      socket.disconnect();
      return false;
    }
    
    // Get user from database
    const user = await getUserById(decoded.data.id, '-password -__v -totpSecret -backupCodes');
    
    if (!user) {
      logger.warn('[DepartmentMonitor] Connection rejected: User not found');
      socket.disconnect();
      return false;
    }

    // Check if user has university access using RoleService
    if (!user.role || !RoleService.isRoleAtLeast(user.role, 'DEPARTMENT_ADMIN')) {
      logger.warn('[DepartmentMonitor] Connection rejected: Insufficient privileges', {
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
    logger.info(`[DepartmentMonitor] User ${user.email} (${user.role}) connected successfully`);
    return true;

  } catch (error) {
    logger.error('[DepartmentMonitor] Authentication error:', error.message);
    socket.disconnect();
    return false;
  }
}

// Initialize websocket server instance
function initializeDepartmentMonitor(socketIO) {
  io = socketIO;
  
  logger.info('[DepartmentMonitor] WebSocket department monitoring initialized');
  
  // Track connections for memory management
  const connectionTracker = new Map();
  
  // Handle client connections for department monitoring
  io.on('connection', async (socket) => {
    logger.debug('[DepartmentMonitor] Client connection attempt:', socket.id);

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
      type: 'department-monitor',
      connectedAt: new Date()
    });

    // Authenticate the connection
    const isAuthenticated = await authenticateSocket(socket);
    if (!isAuthenticated) {
      connectionTracker.delete(socket.id);
      return; // Connection already terminated by authenticateSocket
    }
    
    connectionData.isAuthenticated = true;

    logger.debug('[DepartmentMonitor] Client authenticated:', socket.id);
    
    // Apply security monitoring
    webSocketSecurityService.monitorSuspiciousActivity(socket);

    // Handle department room subscriptions
    socket.on('subscribe:department', (data) => {
      try {
        const { department } = data;
        const user = socket.user;
        
        // SECURITY FIX: Use RoleService for proper department access validation
        if (department) {
          if (RoleService.canManageDepartment(user.role, user.department, department)) {
            socket.join(`department:${department}`);
            socket.join(`department:alerts:${department}`);
            connectionData.subscriptions.add(`department:${department}`);
            connectionData.subscriptions.add(`department:alerts:${department}`);
            logger.debug(`[DepartmentMonitor] ${user.role} ${user.email} subscribed to department:${department}`);
          } else {
            logger.warn(`[DepartmentMonitor] Access denied: ${user.email} tried to access department ${department}`);
            socket.emit('subscription:error', {
              message: 'Unauthorized department access',
              department
            });
            return;
          }
        }
        
        // Role-based room subscriptions
        if (RoleService.isRoleAtLeast(user.role, 'UNIVERSITY_ADMIN')) {
          // Admin users can subscribe to global department updates
          socket.join('department:global');
          connectionData.subscriptions.add('department:global');
          logger.debug(`[DepartmentMonitor] ${user.role} ${user.email} subscribed to global department updates`);
        } else if (user.department) {
          // Department-level users get their own department by default
          socket.join(`department:${user.department}`);
          socket.join(`department:alerts:${user.department}`);
          connectionData.subscriptions.add(`department:${user.department}`);
          connectionData.subscriptions.add(`department:alerts:${user.department}`);
          logger.debug(`[DepartmentMonitor] ${user.role} ${user.email} auto-subscribed to department ${user.department}`);
        }
        
        socket.emit('subscription:confirmed', {
          department,
          global: user.role === 'UNIVERSITY_ADMIN',
          userRole: user.role,
          timestamp: new Date().toISOString()
        });
        
      } catch (error) {
        logger.error('[DepartmentMonitor] Subscription error:', error);
        socket.emit('subscription:error', {
          message: 'Failed to subscribe to department updates',
          error: error.message
        });
      }
    });

    // Handle unsubscription
    socket.on('unsubscribe:department', (data) => {
      try {
        const { department } = data;
        
        if (department) {
          socket.leave(`department:${department}`);
          socket.leave(`department:alerts:${department}`);
          logger.debug(`[DepartmentMonitor] Client ${socket.id} unsubscribed from ${department}`);
        }
        
        socket.leave('department:global');
        
      } catch (error) {
        logger.error('[DepartmentMonitor] Unsubscription error:', error);
      }
    });

    // Handle disconnection with enhanced cleanup
    socket.on('disconnect', (reason) => {
      const user = socket.user;
      const connectionData = connectionTracker.get(socket.id);
      
      if (user) {
        logger.info(`[DepartmentMonitor] User ${user.email} (${user.role}) disconnected: ${reason}`);
      } else {
        logger.debug(`[DepartmentMonitor] Client ${socket.id} disconnected: ${reason}`);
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
      
      logger.debug(`[DepartmentMonitor] Connection cleanup completed for ${socket.id}`);
    });
  });
}

// Emit department status update to specific room
function emitDepartmentUpdate(room, data) {
  if (!io) {
    logger.warn('[DepartmentMonitor] WebSocket not initialized, cannot emit department update');
    return;
  }
  
  try {
    io.to(room).emit('department:update', {
      ...data,
      timestamp: data.timestamp || new Date().toISOString()
    });
    
    logger.debug(`[DepartmentMonitor] Department update emitted to room: ${room}`, {
      department: data.department,
      status: data.status,
      userCount: data.userCount
    });
    
  } catch (error) {
    logger.error('[DepartmentMonitor] Failed to emit department update:', error);
  }
}

// Emit department alert to specific room
function emitDepartmentAlert(room, alertData) {
  if (!io) {
    logger.warn('[DepartmentMonitor] WebSocket not initialized, cannot emit department alert');
    return;
  }
  
  try {
    io.to(room).emit('department:alert', {
      ...alertData,
      timestamp: alertData.timestamp || new Date().toISOString()
    });
    
    logger.warn(`[DepartmentMonitor] Department alert emitted to room: ${room}`, {
      type: alertData.type,
      department: alertData.department,
      message: alertData.message
    });
    
  } catch (error) {
    logger.error('[DepartmentMonitor] Failed to emit department alert:', error);
  }
}

// Emit department status to all connected clients
function broadcastDepartmentStatus(statusData) {
  if (!io) {
    logger.warn('[DepartmentMonitor] WebSocket not initialized, cannot broadcast department status');
    return;
  }
  
  try {
    io.emit('department:status', {
      ...statusData,
      timestamp: new Date().toISOString()
    });
    
    logger.debug('[DepartmentMonitor] Department status broadcasted to all clients');
    
  } catch (error) {
    logger.error('[DepartmentMonitor] Failed to broadcast department status:', error);
  }
}

// Emit department user assignment update
function emitUserAssignmentUpdate(room, data) {
  if (!io) {
    logger.warn('[DepartmentMonitor] WebSocket not initialized, cannot emit user assignment update');
    return;
  }
  
  try {
    io.to(room).emit('department:userAssignment', {
      ...data,
      timestamp: data.timestamp || new Date().toISOString()
    });
    
    logger.debug(`[DepartmentMonitor] User assignment update emitted to room: ${room}`, {
      department: data.department,
      userId: data.userId,
      action: data.action
    });
    
  } catch (error) {
    logger.error('[DepartmentMonitor] Failed to emit user assignment update:', error);
  }
}

// Get current socket connection stats
function getDepartmentMonitorStats() {
  if (!io) {
    return { connected: 0, rooms: [] };
  }
  
  const sockets = io.sockets.sockets;
  const connectedCount = sockets.size;
  
  // Get room information
  const rooms = [];
  for (const [roomName, room] of io.sockets.adapter.rooms) {
    if (roomName.startsWith('department:')) {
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
function isDepartmentMonitorReady() {
  return io !== null;
}

module.exports = {
  initializeDepartmentMonitor,
  emitDepartmentUpdate,
  emitDepartmentAlert,
  broadcastDepartmentStatus,
  emitUserAssignmentUpdate,
  getDepartmentMonitorStats,
  isDepartmentMonitorReady
};