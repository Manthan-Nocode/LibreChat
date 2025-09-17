const { logger } = require('@librechat/data-schemas');
const RoleService = require('./RoleService');
const { getWebSocketSecurityService } = require('./WebSocketSecurityService');
const { WebSocketMemoryManager } = require('./WebSocketMemoryManager');

/**
 * Enhanced Room-Based Security System
 * Provides comprehensive room-based access control and security for WebSocket communications
 */

class RoomSecurityService {
  constructor() {
    this.roomRegistry = new Map();
    this.roomPermissions = new Map();
    this.roomBlacklist = new Set();
    this.roomAuditLog = [];
    this.roomRateLimits = new Map();
    
    this.securityConfig = {
      maxRoomsPerUser: 20,
      maxUsersPerRoom: 100,
      roomNamePattern: /^[a-zA-Z0-9:_\-\.]+$/,
      maxRoomNameLength: 100,
      auditRetention: 7 * 24 * 60 * 60 * 1000, // 7 days
      rateLimitWindow: 60000, // 1 minute
      maxJoinsPerWindow: 10,
      enableRoomEncryption: true,
      validateRoomCreation: true,
      roomAccessTimeout: 30000 // 30 seconds
    };
    
    this.roomTypes = {
      PUBLIC: 'public',
      PRIVATE: 'private',
      RESTRICTED: 'restricted',
      ADMIN: 'admin',
      DEPARTMENT: 'department',
      UNIVERSITY: 'university'
    };
    
    this.initializeRoomSecurity();
  }
  
  /**
   * Initialize room security system
   */
  initializeRoomSecurity() {
    // Initialize room cleanup
    this.cleanupInterval = webSocketMemoryManager.createManagedInterval(() => {
      this.performRoomCleanup();
    }, 5 * 60 * 1000); // Every 5 minutes
    
    // Initialize audit log cleanup
    this.auditCleanupInterval = webSocketMemoryManager.createManagedInterval(() => {
      this.cleanupAuditLog();
    }, 60 * 60 * 1000); // Every hour
    
    logger.info('[RoomSecurity] Room-based security system initialized');
  }
  
  /**
   * Validate room name and format
   */
  validateRoomName(roomName) {
    if (!roomName || typeof roomName !== 'string') {
      return { isValid: false, error: 'Room name is required and must be a string' };
    }
    
    if (roomName.length > this.securityConfig.maxRoomNameLength) {
      return { isValid: false, error: `Room name exceeds maximum length of ${this.securityConfig.maxRoomNameLength}` };
    }
    
    if (!this.securityConfig.roomNamePattern.test(roomName)) {
      return { isValid: false, error: 'Room name contains invalid characters' };
    }
    
    // Check for blacklisted rooms
    if (this.roomBlacklist.has(roomName)) {
      return { isValid: false, error: 'Room is blacklisted' };
    }
    
    return { isValid: true };
  }
  
  /**
   * Determine room type based on name pattern
   */
  determineRoomType(roomName) {
    if (roomName.startsWith('admin:')) return this.roomTypes.ADMIN;
    if (roomName.startsWith('university:')) return this.roomTypes.UNIVERSITY;
    if (roomName.startsWith('department:')) return this.roomTypes.DEPARTMENT;
    if (roomName.startsWith('private:')) return this.roomTypes.PRIVATE;
    if (roomName.startsWith('restricted:')) return this.roomTypes.RESTRICTED;
    return this.roomTypes.PUBLIC;
  }
  
  /**
   * Check if user has permission to access room
   */
  checkRoomPermission(user, roomName, action = 'join') {
    const validation = this.validateRoomName(roomName);
    if (!validation.isValid) {
      return { hasPermission: false, reason: validation.error };
    }
    
    const roomType = this.determineRoomType(roomName);
    const userRole = user.role;
    const userDepartment = user.department;
    
    // Check rate limiting
    const rateLimitKey = `${user._id}:${roomName}:${action}`;
    if (this.isRateLimited(rateLimitKey)) {
      return { hasPermission: false, reason: 'Rate limit exceeded' };
    }
    
    // Room type specific permissions
    switch (roomType) {
      case this.roomTypes.ADMIN:
        if (!RoleService.isRoleAtLeast(userRole, 'UNIVERSITY_ADMIN')) {
          return { hasPermission: false, reason: 'Admin access required' };
        }
        break;
        
      case this.roomTypes.UNIVERSITY:
        if (!RoleService.isRoleAtLeast(userRole, 'UNIVERSITY_ADMIN')) {
          return { hasPermission: false, reason: 'University admin access required' };
        }
        break;
        
      case this.roomTypes.DEPARTMENT:
        const departmentName = roomName.split(':')[1];
        if (!RoleService.canManageDepartment(userRole, userDepartment, departmentName)) {
          return { hasPermission: false, reason: 'Department access denied' };
        }
        break;
        
      case this.roomTypes.RESTRICTED:
        if (!RoleService.isRoleAtLeast(userRole, 'DEPARTMENT_ADMIN')) {
          return { hasPermission: false, reason: 'Restricted room access denied' };
        }
        break;
        
      case this.roomTypes.PRIVATE:
        const privateOwnerId = roomName.split(':')[1];
        if (user._id.toString() !== privateOwnerId && !RoleService.isRoleAtLeast(userRole, 'UNIVERSITY_ADMIN')) {
          return { hasPermission: false, reason: 'Private room access denied' };
        }
        break;
    }
    
    // Check room-specific permissions
    const roomPermission = this.roomPermissions.get(roomName);
    if (roomPermission) {
      if (!roomPermission.allowedRoles.includes(userRole)) {
        return { hasPermission: false, reason: 'Role not permitted in room' };
      }
      
      if (roomPermission.allowedDepartments && roomPermission.allowedDepartments.length > 0) {
        if (!roomPermission.allowedDepartments.includes(userDepartment)) {
          return { hasPermission: false, reason: 'Department not permitted in room' };
        }
      }
    }
    
    // Check room capacity
    const roomInfo = this.roomRegistry.get(roomName);
    if (roomInfo && roomInfo.users.size >= this.securityConfig.maxUsersPerRoom) {
      return { hasPermission: false, reason: 'Room is full' };
    }
    
    // Check user room limit
    const userRoomCount = this.getUserRoomCount(user._id);
    if (userRoomCount >= this.securityConfig.maxRoomsPerUser) {
      return { hasPermission: false, reason: 'Maximum rooms per user exceeded' };
    }
    
    return { hasPermission: true, roomType };
  }
  
  /**
   * Join user to room with security checks
   */
  joinRoom(socket, roomName) {
    const user = socket.user;
    if (!user) {
      return { success: false, error: 'User not authenticated' };
    }
    
    // Check permissions
    const permission = this.checkRoomPermission(user, roomName, 'join');
    if (!permission.hasPermission) {
      this.logRoomActivity(user._id, roomName, 'join_denied', { reason: permission.reason });
      return { success: false, error: permission.reason };
    }
    
    // Register room if not exists
    if (!this.roomRegistry.has(roomName)) {
      this.registerRoom(roomName, permission.roomType);
    }
    
    // Add user to room
    const roomInfo = this.roomRegistry.get(roomName);
    roomInfo.users.set(user._id.toString(), {
      userId: user._id,
      socketId: socket.id,
      joinedAt: new Date(),
      role: user.role,
      department: user.department
    });
    
    // Add socket to room
    socket.join(roomName);
    
    // Log successful join
    this.logRoomActivity(user._id, roomName, 'join_success', {
      roomType: permission.roomType,
      userCount: roomInfo.users.size
    });
    
    logger.info(`[RoomSecurity] User ${user.email} joined room: ${roomName}`);
    
    return { success: true, roomType: permission.roomType, userCount: roomInfo.users.size };
  }
  
  /**
   * Leave room with proper cleanup
   */
  leaveRoom(socket, roomName) {
    const user = socket.user;
    if (!user) {
      return { success: false, error: 'User not authenticated' };
    }
    
    const roomInfo = this.roomRegistry.get(roomName);
    if (!roomInfo) {
      return { success: false, error: 'Room not found' };
    }
    
    // Remove user from room
    roomInfo.users.delete(user._id.toString());
    
    // Remove socket from room
    socket.leave(roomName);
    
    // Log room leave
    this.logRoomActivity(user._id, roomName, 'leave', {
      remainingUsers: roomInfo.users.size
    });
    
    // Clean up empty rooms (except persistent rooms)
    if (roomInfo.users.size === 0 && !roomInfo.persistent) {
      this.cleanupRoom(roomName);
    }
    
    logger.debug(`[RoomSecurity] User ${user.email} left room: ${roomName}`);
    
    return { success: true, remainingUsers: roomInfo.users.size };
  }
  
  /**
   * Register new room in the system
   */
  registerRoom(roomName, roomType, options = {}) {
    const roomInfo = {
      name: roomName,
      type: roomType,
      createdAt: new Date(),
      users: new Map(),
      persistent: options.persistent || false,
      allowedRoles: options.allowedRoles || [],
      allowedDepartments: options.allowedDepartments || [],
      metadata: options.metadata || {}
    };
    
    this.roomRegistry.set(roomName, roomInfo);
    
    // Store custom permissions if provided
    if (options.allowedRoles || options.allowedDepartments) {
      this.roomPermissions.set(roomName, {
        allowedRoles: options.allowedRoles || [],
        allowedDepartments: options.allowedDepartments || []
      });
    }
    
    logger.info(`[RoomSecurity] Room registered: ${roomName} (${roomType})`);
  }
  
  /**
   * Clean up room resources
   */
  cleanupRoom(roomName) {
    this.roomRegistry.delete(roomName);
    this.roomPermissions.delete(roomName);
    
    // Clean up rate limits for this room
    const rateLimitKeys = Array.from(this.roomRateLimits.keys()).filter(key => 
      key.includes(`:${roomName}:`)
    );
    rateLimitKeys.forEach(key => {
      this.roomRateLimits.delete(key);
    });
    
    logger.debug(`[RoomSecurity] Room cleaned up: ${roomName}`);
  }
  
  /**
   * Check if user is rate limited for room actions
   */
  isRateLimited(rateLimitKey) {
    const now = Date.now();
    const windowStart = now - this.securityConfig.rateLimitWindow;
    
    if (!this.roomRateLimits.has(rateLimitKey)) {
      this.roomRateLimits.set(rateLimitKey, []);
    }
    
    const requests = this.roomRateLimits.get(rateLimitKey);
    const validRequests = requests.filter(time => time > windowStart);
    
    if (validRequests.length >= this.securityConfig.maxJoinsPerWindow) {
      return true;
    }
    
    // Add current request
    validRequests.push(now);
    this.roomRateLimits.set(rateLimitKey, validRequests);
    
    return false;
  }
  
  /**
   * Get number of rooms user is in
   */
  getUserRoomCount(userId) {
    let count = 0;
    for (const roomInfo of this.roomRegistry.values()) {
      if (roomInfo.users.has(userId.toString())) {
        count++;
      }
    }
    return count;
  }
  
  /**
   * Log room activity for audit purposes
   */
  logRoomActivity(userId, roomName, action, metadata = {}) {
    const auditEntry = {
      userId,
      roomName,
      action,
      timestamp: new Date(),
      metadata
    };
    
    this.roomAuditLog.push(auditEntry);
  }
  
  /**
   * Perform periodic room cleanup
   */
  performRoomCleanup() {
    const now = Date.now();
    let cleanedRooms = 0;
    
    // Clean up empty non-persistent rooms
    for (const [roomName, roomInfo] of this.roomRegistry) {
      if (roomInfo.users.size === 0 && !roomInfo.persistent) {
        const roomAge = now - roomInfo.createdAt.getTime();
        if (roomAge > 24 * 60 * 60 * 1000) { // 24 hours
          this.cleanupRoom(roomName);
          cleanedRooms++;
        }
      }
    }
    
    // Clean up expired rate limits
    for (const [key, requests] of this.roomRateLimits) {
      const validRequests = requests.filter(time => 
        time > now - this.securityConfig.rateLimitWindow
      );
      if (validRequests.length === 0) {
        this.roomRateLimits.delete(key);
      }
    }
    
    if (cleanedRooms > 0) {
      logger.info(`[RoomSecurity] Cleaned up ${cleanedRooms} empty rooms`);
    }
  }
  
  /**
   * Clean up audit log
   */
  cleanupAuditLog() {
    const cutoffTime = Date.now() - this.securityConfig.auditRetention;
    const originalSize = this.roomAuditLog.length;
    
    this.roomAuditLog = this.roomAuditLog.filter(entry => 
      entry.timestamp.getTime() > cutoffTime
    );
    
    if (this.roomAuditLog.length < originalSize) {
      logger.info(`[RoomSecurity] Cleaned up audit log: ${originalSize - this.roomAuditLog.length} entries removed`);
    }
  }
  
  /**
   * Get room statistics
   */
  getRoomStats() {
    const stats = {
      totalRooms: this.roomRegistry.size,
      totalUsers: 0,
      roomsByType: {},
      userCounts: {},
      auditLogSize: this.roomAuditLog.length,
      blacklistedRooms: this.roomBlacklist.size
    };
    
    // Count rooms by type and users
    for (const roomInfo of this.roomRegistry.values()) {
      stats.totalUsers += roomInfo.users.size;
      
      if (!stats.roomsByType[roomInfo.type]) {
        stats.roomsByType[roomInfo.type] = 0;
      }
      stats.roomsByType[roomInfo.type]++;
      
      // Track user counts per room
      stats.userCounts[roomInfo.name] = roomInfo.users.size;
    }
    
    return stats;
  }
  
  /**
   * Get detailed room information
   */
  getRoomInfo(roomName) {
    const roomInfo = this.roomRegistry.get(roomName);
    if (!roomInfo) {
      return null;
    }
    
    return {
      name: roomInfo.name,
      type: roomInfo.type,
      createdAt: roomInfo.createdAt,
      userCount: roomInfo.users.size,
      persistent: roomInfo.persistent,
      users: Array.from(roomInfo.users.values()).map(user => ({
        userId: user.userId,
        role: user.role,
        department: user.department,
        joinedAt: user.joinedAt
      }))
    };
  }
  
  /**
   * Add room to blacklist
   */
  blacklistRoom(roomName, reason = '') {
    this.roomBlacklist.add(roomName);
    
    // Remove room from registry if exists
    if (this.roomRegistry.has(roomName)) {
      this.cleanupRoom(roomName);
    }
    
    logger.warn(`[RoomSecurity] Room blacklisted: ${roomName} (${reason})`);
  }
  
  /**
   * Remove room from blacklist
   */
  unblacklistRoom(roomName) {
    this.roomBlacklist.delete(roomName);
    logger.info(`[RoomSecurity] Room unblacklisted: ${roomName}`);
  }
  
  /**
   * Clean up all resources
   */
  cleanup() {
    if (this.cleanupInterval) {
      webSocketMemoryManager.clearManagedInterval(this.cleanupInterval);
    }
    
    if (this.auditCleanupInterval) {
      webSocketMemoryManager.clearManagedInterval(this.auditCleanupInterval);
    }
    
    this.roomRegistry.clear();
    this.roomPermissions.clear();
    this.roomBlacklist.clear();
    this.roomAuditLog = [];
    this.roomRateLimits.clear();
    
    logger.info('[RoomSecurity] Room security system cleanup completed');
  }
}

// Singleton instance
let roomSecurityServiceInstance = null;

/**
 * Get room security service instance
 */
function getRoomSecurityService() {
  if (!roomSecurityServiceInstance) {
    roomSecurityServiceInstance = new RoomSecurityService();
  }
  return roomSecurityServiceInstance;
}

module.exports = {
  RoomSecurityService,
  getRoomSecurityService
};