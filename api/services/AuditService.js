const AuditLog = require('../models/AuditLog');
const { logger } = require('@librechat/data-schemas');

/**
 * Audit Service
 * Provides centralized audit logging for all system actions
 */
class AuditService {
  /**
   * Log a user action
   * @param {Object} logData - Audit log data
   * @returns {Promise<Object>} Created audit log
   */
  static async logAction(logData) {
    const requiredFields = ['userId', 'userEmail', 'userRole', 'action', 'resourceType', 'description', 'ipAddress'];
    
    // Validate required fields
    for (const field of requiredFields) {
      if (!logData[field]) {
        logger.error(`Audit log missing required field: ${field}`);
        throw new Error(`Missing required audit field: ${field}`);
      }
    }

    // Set default severity based on action
    if (!logData.severity) {
      logData.severity = this.getDefaultSeverity(logData.action);
    }

    // Add automatic investigation flags for suspicious actions
    if (this.requiresInvestigation(logData.action)) {
      logData.requiresInvestigation = true;
    }

    try {
      const auditLog = await AuditLog.logAction(logData);
      
      // Log critical security events
      if (logData.severity === 'CRITICAL' || logData.requiresInvestigation) {
        logger.warn(`[AUDIT] Critical security event: ${logData.action} by ${logData.userEmail}`, {
          userId: logData.userId,
          action: logData.action,
          ipAddress: logData.ipAddress
        });
      }

      return auditLog;
    } catch (error) {
      logger.error('Failed to create audit log:', error);
      throw error;
    }
  }

  /**
   * Log user management actions
   */
  static async logUserAction(userId, userEmail, userRole, action, targetUser, description, ipAddress, metadata = {}) {
    return this.logAction({
      userId,
      userEmail,
      userRole,
      action,
      resourceType: 'USER',
      resourceId: targetUser._id || targetUser,
      description,
      ipAddress,
      metadata: {
        targetUserEmail: targetUser.email,
        targetUserRole: targetUser.role,
        ...metadata
      }
    });
  }

  /**
   * Log department management actions
   */
  static async logDepartmentAction(userId, userEmail, userRole, action, department, description, ipAddress, metadata = {}) {
    return this.logAction({
      userId,
      userEmail,
      userRole,
      action,
      resourceType: 'DEPARTMENT',
      resourceId: department._id || department,
      description,
      ipAddress,
      metadata: {
        departmentName: department.name,
        ...metadata
      }
    });
  }

  /**
   * Log budget management actions
   */
  static async logBudgetAction(userId, userEmail, userRole, action, budget, description, ipAddress, metadata = {}) {
    return this.logAction({
      userId,
      userEmail,
      userRole,
      action,
      resourceType: 'BUDGET',
      resourceId: budget._id || budget,
      description,
      ipAddress,
      metadata: {
        departmentId: budget.department,
        amount: budget.amount,
        ...metadata
      }
    });
  }

  /**
   * Log login attempts
   */
  static async logLoginAttempt(user, success, ipAddress, userAgent, sessionId, errorMessage = null) {
    return this.logAction({
      userId: user._id,
      userEmail: user.email,
      userRole: user.role,
      action: success ? 'LOGIN_SUCCESS' : 'LOGIN_FAILURE',
      resourceType: 'USER',
      resourceId: user._id,
      description: success ? `Successful login for ${user.email}` : `Failed login attempt for ${user.email}`,
      ipAddress,
      userAgent,
      sessionId,
      result: success ? 'SUCCESS' : 'FAILURE',
      errorMessage,
      severity: success ? 'LOW' : 'MEDIUM'
    });
  }

  /**
   * Log system configuration changes
   */
  static async logSystemConfigChange(userId, userEmail, userRole, configChanges, ipAddress, metadata = {}) {
    return this.logAction({
      userId,
      userEmail,
      userRole,
      action: 'SYSTEM_CONFIG_CHANGED',
      resourceType: 'SYSTEM',
      description: `System configuration modified by ${userEmail}`,
      ipAddress,
      metadata: {
        changes: configChanges,
        ...metadata
      },
      severity: 'HIGH'
    });
  }

  /**
   * Get user audit history
   */
  static async getUserHistory(userId, limit = 100) {
    return AuditLog.getUserActions(userId, limit);
  }

  /**
   * Get resource audit history
   */
  static async getResourceHistory(resourceType, resourceId) {
    return AuditLog.getResourceHistory(resourceType, resourceId);
  }

  /**
   * Get security events requiring investigation
   */
  static async getSecurityEvents(days = 30) {
    return AuditLog.getSecurityEvents('HIGH', days);
  }

  /**
   * Get audit summary for dashboard
   */
  static async getAuditSummary(days = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const pipeline = [
      {
        $match: {
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: null,
          totalActions: { $sum: 1 },
          successCount: { $sum: { $cond: ['$result', 1, 0] } },
          failureCount: { $sum: { $cond: [{ $eq: ['$result', 'FAILURE'] }, 1, 0] } },
          criticalCount: { $sum: { $cond: [{ $eq: ['$severity', 'CRITICAL'] }, 1, 0] } },
          investigationRequired: { $sum: { $cond: ['$requiresInvestigation', 1, 0] } },
          uniqueUsers: { $addToSet: '$userId' }
        }
      },
      {
        $project: {
          totalActions: 1,
          successCount: 1,
          failureCount: 1,
          criticalCount: 1,
          investigationRequired: 1,
          uniqueUserCount: { $size: '$uniqueUsers' }
        }
      }
    ];

    const result = await AuditLog.aggregate(pipeline);
    return result[0] || {};
  }

  /**
   * Get default severity for action
   */
  static getDefaultSeverity(action) {
    const severityMap = {
      'USER_DELETED': 'CRITICAL',
      'USER_SUSPENDED': 'HIGH',
      'USER_ROLE_CHANGED': 'HIGH',
      'SYSTEM_CONFIG_CHANGED': 'HIGH',
      'SECURITY_SETTINGS_MODIFIED': 'CRITICAL',
      'BUDGET_DELETED': 'HIGH',
      'LOGIN_FAILURE': 'MEDIUM',
      'COMPLIANCE_CHECK': 'HIGH',
      'SENSITIVE_DATA_ACCESSED': 'HIGH'
    };

    return severityMap[action] || 'MEDIUM';
  }

  /**
   * Check if action requires investigation
   */
  static requiresInvestigation(action) {
    const investigateActions = [
      'USER_DELETED',
      'SECURITY_SETTINGS_MODIFIED',
      'SENSITIVE_DATA_ACCESSED',
      'SYSTEM_CONFIG_CHANGED',
      'COMPLIANCE_CHECK_FAILED'
    ];

    return investigateActions.includes(action);
  }
}

module.exports = AuditService;