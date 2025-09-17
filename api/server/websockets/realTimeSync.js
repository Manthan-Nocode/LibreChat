const { logger } = require('@librechat/data-schemas');

/**
 * Real-time synchronization system for deep admin-user integration
 * Ensures granular admin changes take immediate effect on user experience
 */

class RealTimeSyncManager {
  constructor(io) {
    this.io = io;
    this.adminConnections = new Map(); // Track admin connections
    this.userConnections = new Map();  // Track user connections
    this.departmentConnections = new Map(); // Track by department
    
    this.setupEventHandlers();
    logger.info('🔄 Real-time sync manager initialized for deep admin-user integration');
  }

  setupEventHandlers() {
    this.io.on('connection', (socket) => {
      this.handleConnection(socket);
    });
  }

  handleConnection(socket) {
    socket.on('register-user', (data) => {
      const { userId, userRole, departmentId, isAdmin } = data;
      
      // Register user connection
      this.userConnections.set(userId, {
        socketId: socket.id,
        socket,
        role: userRole,
        departmentId,
        isAdmin,
        lastActivity: Date.now()
      });

      // Track admin connections separately for broadcasting
      if (isAdmin || ['ADMIN', 'SUPER_ADMIN', 'UNIVERSITY_ADMIN'].includes(userRole)) {
        this.adminConnections.set(userId, socket);
        socket.join('admin-room');
        logger.info(`🔐 Admin user ${userId} connected to real-time sync`);
      }

      // Join department room for targeted updates
      if (departmentId) {
        socket.join(`department-${departmentId}`);
        if (!this.departmentConnections.has(departmentId)) {
          this.departmentConnections.set(departmentId, new Set());
        }
        this.departmentConnections.get(departmentId).add(userId);
      }

      // Join user-specific room for individual updates
      socket.join(`user-${userId}`);
      
      logger.info(`✅ User ${userId} registered for real-time sync (role: ${userRole})`);
    });

    socket.on('disconnect', () => {
      this.handleDisconnection(socket);
    });

    // Listen for admin actions that need real-time propagation
    socket.on('admin-budget-update', (data) => this.handleBudgetUpdate(data));
    socket.on('admin-quota-change', (data) => this.handleQuotaChange(data));
    socket.on('admin-permission-change', (data) => this.handlePermissionChange(data));
    socket.on('admin-department-update', (data) => this.handleDepartmentUpdate(data));
  }

  handleDisconnection(socket) {
    // Find and remove user from all tracking maps
    for (const [userId, connection] of this.userConnections.entries()) {
      if (connection.socketId === socket.id) {
        this.userConnections.delete(userId);
        this.adminConnections.delete(userId);
        
        // Remove from department tracking
        for (const [deptId, users] of this.departmentConnections.entries()) {
          users.delete(userId);
          if (users.size === 0) {
            this.departmentConnections.delete(deptId);
          }
        }
        
        logger.info(`❌ User ${userId} disconnected from real-time sync`);
        break;
      }
    }
  }

  // Real-time budget updates that instantly affect users
  handleBudgetUpdate(data) {
    const { departmentId, userId, newBudget, budgetType, adminId } = data;
    
    const updateData = {
      type: 'budget-update',
      departmentId,
      userId,
      newBudget,
      budgetType,
      timestamp: Date.now(),
      adminId
    };

    if (userId) {
      // Individual user budget update
      this.io.to(`user-${userId}`).emit('budget-updated', updateData);
      logger.info(`💰 Budget updated for user ${userId} by admin ${adminId}`);
    } else if (departmentId) {
      // Department-wide budget update
      this.io.to(`department-${departmentId}`).emit('budget-updated', updateData);
      logger.info(`🏢 Department ${departmentId} budget updated by admin ${adminId}`);
    }

    // Notify all admins of the budget change
    this.io.to('admin-room').emit('admin-budget-notification', updateData);
  }

  // Real-time quota changes that immediately affect user access
  handleQuotaChange(data) {
    const { userId, departmentId, newQuota, quotaType, adminId } = data;
    
    const updateData = {
      type: 'quota-change',
      userId,
      departmentId,
      newQuota,
      quotaType,
      timestamp: Date.now(),
      adminId,
      requiresReauth: false // Users don't need to re-login
    };

    if (userId) {
      // Send quota update directly to user
      this.io.to(`user-${userId}`).emit('quota-updated', updateData);
      
      // Log compliance activity
      this.logComplianceActivity('quota-change', userId, updateData);
      logger.info(`📊 Quota updated for user ${userId} by admin ${adminId}`);
    } else if (departmentId) {
      // Department-wide quota update
      this.io.to(`department-${departmentId}`).emit('quota-updated', updateData);
      logger.info(`🏢 Department ${departmentId} quota updated by admin ${adminId}`);
    }

    // Notify admins
    this.io.to('admin-room').emit('admin-quota-notification', updateData);
  }

  // Real-time permission changes that instantly affect user capabilities
  handlePermissionChange(data) {
    const { userId, newPermissions, newRole, adminId, reason } = data;
    
    const updateData = {
      type: 'permission-change',
      userId,
      newPermissions,
      newRole,
      adminId,
      reason,
      timestamp: Date.now(),
      requiresUIRefresh: true
    };

    // Send permission update directly to user
    this.io.to(`user-${userId}`).emit('permissions-updated', updateData);
    
    // Log compliance activity
    this.logComplianceActivity('permission-change', userId, updateData);
    
    // Update user role in our tracking
    const userConnection = this.userConnections.get(userId);
    if (userConnection) {
      userConnection.role = newRole;
    }

    // Notify admins
    this.io.to('admin-room').emit('admin-permission-notification', updateData);
    
    logger.info(`🔐 Permissions updated for user ${userId} to role ${newRole} by admin ${adminId}`);
  }

  // Real-time department updates
  handleDepartmentUpdate(data) {
    const { departmentId, updates, adminId } = data;
    
    const updateData = {
      type: 'department-update',
      departmentId,
      updates,
      adminId,
      timestamp: Date.now()
    };

    // Notify all users in the department
    this.io.to(`department-${departmentId}`).emit('department-updated', updateData);
    
    // Notify admins
    this.io.to('admin-room').emit('admin-department-notification', updateData);
    
    logger.info(`🏢 Department ${departmentId} updated by admin ${adminId}`);
  }

  // Track user activity for compliance in real-time
  trackUserActivity(userId, activityType, activityData) {
    const activity = {
      userId,
      activityType,
      activityData,
      timestamp: Date.now(),
      sessionId: this.userConnections.get(userId)?.socketId
    };

    // Send to compliance monitoring
    this.io.to('admin-room').emit('user-activity', activity);
    
    // Log to compliance system
    this.logComplianceActivity(activityType, userId, activity);
    
    // Update user's last activity
    const userConnection = this.userConnections.get(userId);
    if (userConnection) {
      userConnection.lastActivity = Date.now();
    }
  }

  // Compliance logging for all activities
  logComplianceActivity(activityType, userId, data) {
    const complianceLog = {
      activityType,
      userId,
      data,
      timestamp: Date.now(),
      source: 'real-time-sync'
    };

    // Emit to compliance dashboard
    this.io.to('admin-room').emit('compliance-log', complianceLog);
    
    // Store in database (handled by compliance middleware)
    this.storeComplianceLog(complianceLog);
  }

  async storeComplianceLog(logData) {
    try {
      // This would integrate with your compliance logging system
      // For now, we'll emit to a dedicated compliance service
      this.io.emit('store-compliance-log', logData);
    } catch (error) {
      logger.error('❌ Failed to store compliance log:', error);
    }
  }

  // Broadcast system-wide announcements from admin
  broadcastSystemAnnouncement(adminId, announcement) {
    const broadcastData = {
      type: 'system-announcement',
      adminId,
      announcement,
      timestamp: Date.now()
    };

    // Send to all connected users
    this.io.emit('system-announcement', broadcastData);
    
    logger.info(`📢 System announcement broadcast by admin ${adminId}`);
  }

  // Get real-time statistics for admin dashboard
  getRealTimeStats() {
    return {
      activeUsers: this.userConnections.size,
      activeAdmins: this.adminConnections.size,
      activeDepartments: this.departmentConnections.size,
      connectionsPerDepartment: Object.fromEntries(
        Array.from(this.departmentConnections.entries()).map(([deptId, users]) => [deptId, users.size])
      ),
      timestamp: Date.now()
    };
  }

  // Force refresh user sessions (for critical updates)
  forceUserRefresh(userId, reason) {
    const refreshData = {
      type: 'force-refresh',
      reason,
      timestamp: Date.now()
    };

    this.io.to(`user-${userId}`).emit('force-refresh', refreshData);
    logger.info(`🔄 Force refresh sent to user ${userId}: ${reason}`);
  }
}

module.exports = RealTimeSyncManager;