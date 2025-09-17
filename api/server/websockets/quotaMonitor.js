const { Server } = require('socket.io');
const { UniversityQuota } = require('../../models/university');
const { UniversityUsage } = require('../../models/university');
const { UniversityBudget } = require('../../models/university');
const mongoose = require('mongoose');
const AuditService = require('../../services/auditService');
const logger = require('../../utils/logger');
const UnifiedJWTService = require('~/services/UnifiedJWTService');

class QuotaMonitor {
  constructor(io) {
    this.io = io;
    this.connectedClients = new Map();
    this.departmentMonitors = new Map();
    this.userMonitors = new Map();

    this.setupEventHandlers();
    this.startPeriodicUpdates();
  }

  setupEventHandlers() {
    // Handle client connections
    this.io.on('connection', (socket) => {
      logger.info('[QuotaMonitor] Client connected:', socket.id);

      // Handle authentication
      socket.on('authenticate', async (data) => {
        try {
          const { token } = data;

          if (!token) {
            socket.emit('auth_error', { message: 'No token provided' });
            return;
          }

          // Use UnifiedJWTService for consistent authentication
          const decoded = await UnifiedJWTService.verifyToken(token, 'access', {
            issuer: 'librechat',
            audience: 'librechat-users'
          });

          if (!decoded.success) {
            socket.emit('auth_error', { message: 'Invalid token', error: decoded.error });
            return;
          }

          // Store client info
          this.connectedClients.set(socket.id, {
            userId: decoded.data.id,
            userRole: decoded.data.role,
            department: decoded.data.department,
            socketId: socket.id,
            connectedAt: new Date()
          });

          // Join appropriate rooms based on user role
          if (decoded.data.role === 'SUPER_ADMIN' || decoded.data.role === 'ADMIN') {
            socket.join('university_quota');
            socket.join('all_departments');
          }

          if (decoded.department) {
            socket.join(`department_${decoded.department}`);
          }

          socket.join(`user_${decoded.id}`);

          // Send initial quota data
          await this.sendInitialQuotaData(socket, decoded);

          socket.emit('authenticated', {
            success: true,
            message: 'Quota monitoring authenticated'
          });

          logger.info('[QuotaMonitor] Client authenticated:', socket.id, 'User:', decoded.id);

        } catch (error) {
          logger.error('[QuotaMonitor] Authentication error:', error);
          socket.emit('auth_error', { message: 'Authentication failed' });
          socket.disconnect();
        }
      });

      // Handle quota check requests
      socket.on('check_quota', async (data) => {
        try {
          const { tokensNeeded = 0, cost = 0, modelTier = 'cost-optimized' } = data;
          const client = this.connectedClients.get(socket.id);

          if (!client) {
            socket.emit('quota_check_error', { message: 'Not authenticated' });
            return;
          }

          const userQuota = await UniversityQuota.findOne({
            level: 'user',
            userId: client.userId,
            isActive: true
          });

          if (!userQuota) {
            socket.emit('quota_check_error', { message: 'Quota not found' });
            return;
          }

          const result = userQuota.canMakeRequest(tokensNeeded, cost, modelTier);

          socket.emit('quota_check_result', result);

        } catch (error) {
          logger.error('[QuotaMonitor] Error checking quota:', error);
          socket.emit('quota_check_error', { message: 'Failed to check quota' });
        }
      });

      // Handle subscription requests
      socket.on('subscribe', async (data) => {
        try {
          const { type, id } = data;
          const client = this.connectedClients.get(socket.id);

          if (!client) {
            socket.emit('subscription_error', { message: 'Not authenticated' });
            return;
          }

          switch (type) {
            case 'university':
              socket.join('university_quota');
              break;
            case 'department':
              socket.join(`department_${id}`);
              break;
            case 'user':
              socket.join(`user_${id}`);
              break;
          }

          socket.emit('subscribed', { type, id });

        } catch (error) {
          logger.error('[QuotaMonitor] Error handling subscription:', error);
          socket.emit('subscription_error', { message: 'Failed to subscribe' });
        }
      });

      // Handle unsubscription requests
      socket.on('unsubscribe', async (data) => {
        try {
          const { type, id } = data;

          switch (type) {
            case 'university':
              socket.leave('university_quota');
              break;
            case 'department':
              socket.leave(`department_${id}`);
              break;
            case 'user':
              socket.leave(`user_${id}`);
              break;
          }

          socket.emit('unsubscribed', { type, id });

        } catch (error) {
          logger.error('[QuotaMonitor] Error handling unsubscription:', error);
        }
      });

      // Handle disconnections
      socket.on('disconnect', () => {
        logger.info('[QuotaMonitor] Client disconnected:', socket.id);
        this.connectedClients.delete(socket.id);
      });
    });
  }

  async sendInitialQuotaData(socket, decoded) {
    try {
      // Send user quota data
      const userQuota = await UniversityQuota.findOne({
        level: 'user',
        userId: decoded.id,
        isActive: true
      }).lean();

      if (userQuota) {
        socket.emit('user_quota_update', {
          userId: decoded.id,
          quota: userQuota,
          timestamp: new Date()
        });
      }

      // Send department quota data if applicable
      if (decoded.department) {
        const departmentQuota = await UniversityQuota.findOne({
          level: 'department',
          department: decoded.department,
          isActive: true
        }).lean();

        if (departmentQuota) {
          socket.emit('department_quota_update', {
            department: decoded.department,
            quota: departmentQuota,
            timestamp: new Date()
          });
        }
      }

      // Send university quota data for admins
      if (decoded.role === 'SUPER_ADMIN' || decoded.role === 'ADMIN') {
        const universityQuota = await UniversityQuota.findOne({
          level: 'university',
          isActive: true
        }).lean();

        if (universityQuota) {
          socket.emit('university_quota_update', {
            quota: universityQuota,
            timestamp: new Date()
          });
        }
      }

    } catch (error) {
      logger.error('[QuotaMonitor] Error sending initial quota data:', error);
    }
  }

  startPeriodicUpdates() {
    // Update university quota every 30 seconds
    setInterval(async () => {
      await this.updateUniversityQuota();
    }, 30000);

    // Update department quotas every 15 seconds
    setInterval(async () => {
      await this.updateDepartmentQuotas();
    }, 15000);

    // Update user quotas every 10 seconds
    setInterval(async () => {
      await this.updateUserQuotas();
    }, 10000);

    // Check for quota alerts every minute
    setInterval(async () => {
      await this.checkQuotaAlerts();
    }, 60000);

    logger.info('[QuotaMonitor] Periodic updates started');
  }

  async updateUniversityQuota() {
    try {
      const universityQuota = await UniversityQuota.findOne({
        level: 'university',
        isActive: true
      });

      if (universityQuota) {
        const usage = await this.calculateUniversityUsage();

        const update = {
          quota: universityQuota,
          usage,
          timestamp: new Date()
        };

        this.io.to('university_quota').emit('university_quota_update', update);
      }

    } catch (error) {
      logger.error('[QuotaMonitor] Error updating university quota:', error);
    }
  }

  async updateDepartmentQuotas() {
    try {
      const departments = await UniversityQuota.find({
        level: 'department',
        isActive: true
      });

      for (const deptQuota of departments) {
        const usage = await this.calculateDepartmentUsage(deptQuota.department);

        const update = {
          department: deptQuota.department,
          quota: deptQuota,
          usage,
          timestamp: new Date()
        };

        this.io.to(`department_${deptQuota.department}`).emit('department_quota_update', update);
      }

    } catch (error) {
      logger.error('[QuotaMonitor] Error updating department quotas:', error);
    }
  }

  async updateUserQuotas() {
    try {
      const userQuotas = await UniversityQuota.find({
        level: 'user',
        isActive: true
      }).limit(50); // Process in batches

      for (const userQuota of userQuotas) {
        const usage = await this.calculateUserUsage(userQuota.userId);

        const update = {
          userId: userQuota.userId,
          quota: userQuota,
          usage,
          timestamp: new Date()
        };

        this.io.to(`user_${userQuota.userId}`).emit('user_quota_update', update);
      }

    } catch (error) {
      logger.error('[QuotaMonitor] Error updating user quotas:', error);
    }
  }

  async calculateUniversityUsage() {
    try {
      const currentMonth = new Date();
      currentMonth.setDate(1);
      currentMonth.setHours(0, 0, 0, 0);

      const usage = await UniversityUsage.aggregate([
        {
          $match: {
            timestamp: { $gte: currentMonth }
          }
        },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: '$requests' },
            totalTokens: { $sum: '$tokens' },
            totalCost: { $sum: '$totalCost' },
            uniqueDepartments: { $addToSet: '$department' },
            uniqueUsers: { $addToSet: '$userId' }
          }
        }
      ]);

      return usage[0] || {
        totalRequests: 0,
        totalTokens: 0,
        totalCost: 0,
        uniqueDepartments: [],
        uniqueUsers: []
      };

    } catch (error) {
      logger.error('[QuotaMonitor] Error calculating university usage:', error);
      return {
        totalRequests: 0,
        totalTokens: 0,
        totalCost: 0,
        uniqueDepartments: [],
        uniqueUsers: []
      };
    }
  }

  async calculateDepartmentUsage(department) {
    try {
      const currentMonth = new Date();
      currentMonth.setDate(1);
      currentMonth.setHours(0, 0, 0, 0);

      const usage = await UniversityUsage.aggregate([
        {
          $match: {
            department: department,
            timestamp: { $gte: currentMonth }
          }
        },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: '$requests' },
            totalTokens: { $sum: '$tokens' },
            totalCost: { $sum: '$totalCost' },
            uniqueUsers: { $addToSet: '$userId' }
          }
        }
      ]);

      return usage[0] || {
        totalRequests: 0,
        totalTokens: 0,
        totalCost: 0,
        uniqueUsers: []
      };

    } catch (error) {
      logger.error('[QuotaMonitor] Error calculating department usage:', error);
      return {
        totalRequests: 0,
        totalTokens: 0,
        totalCost: 0,
        uniqueUsers: []
      };
    }
  }

  async calculateUserUsage(userId) {
    try {
      const currentMonth = new Date();
      currentMonth.setDate(1);
      currentMonth.setHours(0, 0, 0, 0);

      const usage = await UniversityUsage.aggregate([
        {
          $match: {
            userId: new mongoose.Types.ObjectId(userId),
            timestamp: { $gte: currentMonth }
          }
        },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: '$requests' },
            totalTokens: { $sum: '$tokens' },
            totalCost: { $sum: '$totalCost' }
          }
        }
      ]);

      return usage[0] || {
        totalRequests: 0,
        totalTokens: 0,
        totalCost: 0
      };

    } catch (error) {
      logger.error('[QuotaMonitor] Error calculating user usage:', error);
      return {
        totalRequests: 0,
        totalTokens: 0,
        totalCost: 0
      };
    }
  }

  async checkQuotaAlerts() {
    try {
      const userQuotas = await UniversityQuota.find({
        level: 'user',
        isActive: true,
        'alerts.enabled': true
      });

      const now = new Date();

      for (const quota of userQuotas) {
        const alerts = [];

        // Check premium quota alerts
        const premiumUtilization = quota.monthlyQuotas.premium.allocated > 0
          ? (quota.monthlyQuotas.premium.used / quota.monthlyQuotas.premium.allocated) * 100
          : 0;

        if (premiumUtilization >= quota.alerts.thresholds.critical &&
            (!quota.alerts.lastCriticalAlert ||
             new Date(quota.alerts.lastCriticalAlert).getMonth() !== now.getMonth())) {
          alerts.push({
            type: 'critical',
            quotaType: 'premium',
            utilization: premiumUtilization,
            message: `Critical: Premium budget at ${premiumUtilization.toFixed(1)}% utilization`
          });
        } else if (premiumUtilization >= quota.alerts.thresholds.warning &&
                   (!quota.alerts.lastWarningAlert ||
                    new Date(quota.alerts.lastWarningAlert).getDate() !== now.getDate())) {
          alerts.push({
            type: 'warning',
            quotaType: 'premium',
            utilization: premiumUtilization,
            message: `Warning: Premium budget at ${premiumUtilization.toFixed(1)}% utilization`
          });
        }

        // Check token quota alerts
        const tokenUtilization = quota.monthlyQuotas.tokens.allocated > 0
          ? (quota.monthlyQuotas.tokens.used / quota.monthlyQuotas.tokens.allocated) * 100
          : 0;

        if (tokenUtilization >= quota.alerts.thresholds.critical &&
            (!quota.alerts.lastCriticalAlert ||
             new Date(quota.alerts.lastCriticalAlert).getMonth() !== now.getMonth())) {
          alerts.push({
            type: 'critical',
            quotaType: 'tokens',
            utilization: tokenUtilization,
            message: `Critical: Token quota at ${tokenUtilization.toFixed(1)}% utilization`
          });
        } else if (tokenUtilization >= quota.alerts.thresholds.warning &&
                   (!quota.alerts.lastWarningAlert ||
                    new Date(quota.alerts.lastWarningAlert).getDate() !== now.getDate())) {
          alerts.push({
            type: 'warning',
            quotaType: 'tokens',
            utilization: tokenUtilization,
            message: `Warning: Token quota at ${tokenUtilization.toFixed(1)}% utilization`
          });
        }

        // Send alerts
        if (alerts.length > 0) {
          this.io.to(`user_${quota.userId}`).emit('quota_alert', {
            userId: quota.userId,
            alerts,
            timestamp: now
          });

          // Update alert timestamps
          if (alerts.some(a => a.type === 'critical')) {
            quota.alerts.lastCriticalAlert = now;
          }
          if (alerts.some(a => a.type === 'warning')) {
            quota.alerts.lastWarningAlert = now;
          }

          await quota.save();
        }
      }

    } catch (error) {
      logger.error('[QuotaMonitor] Error checking quota alerts:', error);
    }
  }

  // Public method to get connected clients count
  getConnectedClientsCount() {
    return this.connectedClients.size;
  }

  // Public method to get monitoring statistics
  getMonitoringStats() {
    return {
      connectedClients: this.connectedClients.size,
      departmentMonitors: this.departmentMonitors.size,
      userMonitors: this.userMonitors.size,
      timestamp: new Date()
    };
  }
}

// Singleton instance
let quotaMonitorInstance = null;

function initializeQuotaMonitor(io) {
  if (!quotaMonitorInstance) {
    quotaMonitorInstance = new QuotaMonitor(io);
    logger.info('[QuotaMonitor] Quota monitoring system initialized');
  }
  return quotaMonitorInstance;
}

module.exports = {
  initializeQuotaMonitor,
  QuotaMonitor
};