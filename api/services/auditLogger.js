const { logger } = require('@librechat/data-schemas');
const mongoose = require('mongoose');

/**
 * Comprehensive Audit Logging System
 * Tracks all security-relevant events for compliance and forensic analysis
 */
class AuditLogger {
  constructor() {
    this.auditLevels = {
      EMERGENCY: 'emergency',
      ALERT: 'alert',
      CRITICAL: 'critical',
      ERROR: 'error',
      WARNING: 'warning',
      NOTICE: 'notice',
      INFO: 'info',
      DEBUG: 'debug'
    };

    this.auditCategories = {
      AUTHENTICATION: 'authentication',
      AUTHORIZATION: 'authorization',
      DATA_ACCESS: 'data_access',
      DATA_MODIFICATION: 'data_modification',
      ADMINISTRATION: 'administration',
      SECURITY: 'security',
      SYSTEM: 'system',
      COMPLIANCE: 'compliance'
    };

    this.sensitiveDataPatterns = [
      /password/i,
      /secret/i,
      /key/i,
      /token/i,
      /ssn/i,
      /credit.*card/i,
      /bank.*account/i,
      /personal.*id/i
    ];
  }

  /**
   * Log authentication events
   */
  logAuthentication(event, req, additionalData = {}) {
    const auditEvent = {
      category: this.auditCategories.AUTHENTICATION,
      eventType: event,
      userId: req.user?.id || req.user?._id,
      sessionId: req.sessionID,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
      method: req.method,
      path: req.path,
      success: additionalData.success !== false,
      details: this.sanitizeData(additionalData),
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development'
    };

    this.logAuditEvent(auditEvent);
  }

  /**
   * Log authorization events
   */
  logAuthorization(event, req, resource, action, success = true) {
    const auditEvent = {
      category: this.auditCategories.AUTHORIZATION,
      eventType: event,
      userId: req.user?.id || req.user?._id,
      userRole: req.user?.role,
      universityRole: req.user?.universityRole,
      department: req.user?.department,
      resource,
      action,
      success,
      ipAddress: req.ip,
      path: req.path,
      timestamp: new Date().toISOString()
    };

    this.logAuditEvent(auditEvent);
  }

  /**
   * Log data access events
   */
  logDataAccess(event, req, resource, recordId = null, additionalData = {}) {
    const auditEvent = {
      category: this.auditCategories.DATA_ACCESS,
      eventType: event,
      userId: req.user?.id || req.user?._id,
      resource,
      recordId,
      method: req.method,
      path: req.path,
      query: this.sanitizeQuery(req.query),
      details: this.sanitizeData(additionalData),
      ipAddress: req.ip,
      timestamp: new Date().toISOString()
    };

    this.logAuditEvent(auditEvent);
  }

  /**
   * Log data modification events
   */
  logDataModification(event, req, resource, recordId, changes = {}, additionalData = {}) {
    const auditEvent = {
      category: this.auditCategories.DATA_MODIFICATION,
      eventType: event,
      userId: req.user?.id || req.user?._id,
      resource,
      recordId,
      changes: this.sanitizeData(changes),
      method: req.method,
      path: req.path,
      details: this.sanitizeData(additionalData),
      ipAddress: req.ip,
      timestamp: new Date().toISOString()
    };

    this.logAuditEvent(auditEvent);
  }

  /**
   * Log administration events
   */
  logAdministration(event, req, action, targetUser = null, additionalData = {}) {
    const auditEvent = {
      category: this.auditCategories.ADMINISTRATION,
      eventType: event,
      adminUserId: req.user?.id || req.user?._id,
      adminRole: req.user?.role,
      targetUserId: targetUser?.id || targetUser?._id,
      action,
      method: req.method,
      path: req.path,
      details: this.sanitizeData(additionalData),
      ipAddress: req.ip,
      timestamp: new Date().toISOString()
    };

    this.logAuditEvent(auditEvent);
  }

  /**
   * Log security events
   */
  logSecurity(event, req, severity = 'warning', additionalData = {}) {
    const auditEvent = {
      category: this.auditCategories.SECURITY,
      eventType: event,
      severity,
      userId: req.user?.id || req.user?._id,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
      path: req.path,
      method: req.method,
      details: this.sanitizeData(additionalData),
      timestamp: new Date().toISOString(),
      requiresInvestigation: severity === 'critical' || severity === 'alert'
    };

    this.logAuditEvent(auditEvent);

    // For critical security events, also log as security alerts
    if (severity === 'critical' || severity === 'alert') {
      this.logSecurityAlert(auditEvent);
    }
  }

  /**
   * Log compliance events
   */
  logCompliance(event, req, regulation, additionalData = {}) {
    const auditEvent = {
      category: this.auditCategories.COMPLIANCE,
      eventType: event,
      regulation,
      userId: req.user?.id || req.user?._id,
      action: req.method,
      resource: req.path,
      details: this.sanitizeData(additionalData),
      ipAddress: req.ip,
      timestamp: new Date().toISOString()
    };

    this.logAuditEvent(auditEvent);
  }

  /**
   * Log system events
   */
  logSystem(event, additionalData = {}) {
    const auditEvent = {
      category: this.auditCategories.SYSTEM,
      eventType: event,
      details: this.sanitizeData(additionalData),
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development'
    };

    this.logAuditEvent(auditEvent);
  }

  /**
   * Main audit event logging method
   */
  logAuditEvent(auditEvent) {
    // Generate unique event ID
    const eventId = this.generateEventId();

    // Add metadata
    auditEvent.eventId = eventId;
    auditEvent.serverHostname = require('os').hostname();
    auditEvent.processId = process.pid;

    // Determine log level based on event type and severity
    const logLevel = this.determineLogLevel(auditEvent);

    // Log the event
    logger.log(logLevel, 'Audit Event', auditEvent);

    // Store in database if available
    this.storeAuditEvent(auditEvent).catch(err => {
      logger.error('Failed to store audit event', { 
        eventId, 
        error: err.message,
        auditEvent 
      });
    });

    // Check for suspicious patterns
    this.analyzeForSuspiciousActivity(auditEvent);
  }

  /**
   * Generate unique event ID
   */
  generateEventId() {
    return `audit_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Determine appropriate log level
   */
  determineLogLevel(auditEvent) {
    const { category, eventType, success, severity } = auditEvent;

    // Security events with high severity
    if (category === this.auditCategories.SECURITY) {
      if (severity === 'critical' || severity === 'alert') {
        return 'error';
      }
      return 'warn';
    }

    // Failed authentication attempts
    if (category === this.auditCategories.AUTHENTICATION && !success) {
      return 'warn';
    }

    // Failed authorization attempts
    if (category === this.auditCategories.AUTHORIZATION && !success) {
      return 'warn';
    }

    // Administrative actions
    if (category === this.auditCategories.ADMINISTRATION) {
      return 'info';
    }

    // Data modifications
    if (category === this.auditCategories.DATA_MODIFICATION) {
      return 'info';
    }

    // Default level
    return 'debug';
  }

  /**
   * Sanitize data to remove sensitive information
   */
  sanitizeData(data) {
    if (!data || typeof data !== 'object') {
      return data;
    }

    const sanitized = {};

    for (const [key, value] of Object.entries(data)) {
      if (this.isSensitiveField(key) || this.isSensitiveValue(value)) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof value === 'object' && value !== null) {
        sanitized[key] = this.sanitizeData(value);
      } else {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }

  /**
   * Check if field name indicates sensitive data
   */
  isSensitiveField(fieldName) {
    return this.sensitiveDataPatterns.some(pattern => 
      pattern.test(fieldName)
    );
  }

  /**
   * Check if value contains sensitive data
   */
  isSensitiveValue(value) {
    if (typeof value !== 'string') return false;
    return this.sensitiveDataPatterns.some(pattern => 
      pattern.test(value)
    );
  }

  /**
   * Sanitize query parameters
   */
  sanitizeQuery(query) {
    if (!query || typeof query !== 'object') {
      return {};
    }

    return this.sanitizeData(query);
  }

  /**
   * Store audit event in database
   */
  async storeAuditEvent(auditEvent) {
    try {
      // Try to use existing AuditLog model if available
      const AuditLog = mongoose.models.AuditLog;
      if (AuditLog) {
        const auditLog = new AuditLog(auditEvent);
        await auditLog.save();
      }
    } catch (error) {
      // Database storage failed, but we've already logged it
      logger.debug('Audit event database storage failed', { 
        eventId: auditEvent.eventId,
        error: error.message 
      });
    }
  }

  /**
   * Log security alert for immediate attention
   */
  logSecurityAlert(auditEvent) {
    logger.error('SECURITY ALERT', {
      ...auditEvent,
      requiresImmediateAttention: true,
      escalationNeeded: true
    });

    // Here you could integrate with external security monitoring systems
    // For example: Slack alerts, email notifications, SIEM integration
  }

  /**
   * Analyze audit event for suspicious patterns
   */
  analyzeForSuspiciousActivity(auditEvent) {
    const { category, eventType, ipAddress, userId, success } = auditEvent;

    // Check for multiple failed authentication attempts
    if (category === this.auditCategories.AUTHENTICATION && !success) {
      this.trackFailedAuthAttempts(ipAddress, userId);
    }

    // Check for privilege escalation attempts
    if (category === this.auditCategories.AUTHORIZATION && !success) {
      this.trackFailedAuthorizationAttempts(userId, auditEvent.resource);
    }

    // Check for unusual data access patterns
    if (category === this.auditCategories.DATA_ACCESS) {
      this.trackDataAccessPatterns(userId, auditEvent.resource);
    }
  }

  /**
   * Track failed authentication attempts
   */
  trackFailedAuthAttempts(ipAddress, userId) {
    const key = `failed_auth_${ipAddress}_${userId || 'anonymous'}`;
    const now = Date.now();
    
    // Simple in-memory tracking (in production, use Redis or database)
    if (!this.failedAuthAttempts) {
      this.failedAuthAttempts = new Map();
    }

    const attempts = this.failedAuthAttempts.get(key) || [];
    attempts.push(now);
    
    // Keep only attempts from last 15 minutes
    const recentAttempts = attempts.filter(time => now - time < 15 * 60 * 1000);
    this.failedAuthAttempts.set(key, recentAttempts);

    // If too many failed attempts, trigger security alert
    if (recentAttempts.length >= 5) {
      this.logSecurity('BRUTE_FORCE_DETECTED', { ip: ipAddress, userId }, 'critical', {
        attemptCount: recentAttempts.length,
        timeWindow: '15 minutes'
      });
    }
  }

  /**
   * Track failed authorization attempts
   */
  trackFailedAuthorizationAttempts(userId, resource) {
    if (!userId) return;

    const key = `failed_authz_${userId}_${resource}`;
    const now = Date.now();
    
    if (!this.failedAuthzAttempts) {
      this.failedAuthzAttempts = new Map();
    }

    const attempts = this.failedAuthzAttempts.get(key) || [];
    attempts.push(now);
    
    // Keep only attempts from last hour
    const recentAttempts = attempts.filter(time => now - time < 60 * 60 * 1000);
    this.failedAuthzAttempts.set(key, recentAttempts);

    // If too many failed attempts, trigger security alert
    if (recentAttempts.length >= 10) {
      this.logSecurity('PRIVILEGE_ESCALATION_ATTEMPT', { userId, resource }, 'alert', {
        attemptCount: recentAttempts.length,
        timeWindow: '1 hour'
      });
    }
  }

  /**
   * Track data access patterns
   */
  trackDataAccessPatterns(userId, resource) {
    if (!userId) return;

    const key = `data_access_${userId}`;
    const now = Date.now();
    
    if (!this.dataAccessPatterns) {
      this.dataAccessPatterns = new Map();
    }

    const accesses = this.dataAccessPatterns.get(key) || [];
    accesses.push({ resource, timestamp: now });
    
    // Keep only accesses from last hour
    const recentAccesses = accesses.filter(access => now - access.timestamp < 60 * 60 * 1000);
    this.dataAccessPatterns.set(key, recentAccesses);

    // Check for unusual access patterns (e.g., too many different resources)
    const uniqueResources = new Set(recentAccesses.map(access => access.resource));
    if (uniqueResources.size >= 50) {
      this.logSecurity('EXCESSIVE_DATA_ACCESS', { userId, resourceCount: uniqueResources.size }, 'warning', {
        accessCount: recentAccesses.length,
        timeWindow: '1 hour'
      });
    }
  }

  /**
   * Generate audit report for compliance
   */
  async generateAuditReport(startDate, endDate, filters = {}) {
    try {
      const AuditLog = mongoose.models.AuditLog;
      if (!AuditLog) {
        throw new Error('AuditLog model not available');
      }

      const query = {
        timestamp: {
          $gte: new Date(startDate),
          $lte: new Date(endDate)
        },
        ...filters
      };

      const events = await AuditLog.find(query).sort({ timestamp: 1 });
      
      return {
        period: { startDate, endDate },
        totalEvents: events.length,
        eventsByCategory: this.groupEventsByCategory(events),
        eventsByUser: this.groupEventsByUser(events),
        securityEvents: events.filter(e => e.category === this.auditCategories.SECURITY),
        complianceEvents: events.filter(e => e.category === this.auditCategories.COMPLIANCE)
      };
    } catch (error) {
      logger.error('Failed to generate audit report', { error: error.message });
      throw error;
    }
  }

  /**
   * Group events by category
   */
  groupEventsByCategory(events) {
    return events.reduce((acc, event) => {
      acc[event.category] = (acc[event.category] || 0) + 1;
      return acc;
    }, {});
  }

  /**
   * Group events by user
   */
  groupEventsByUser(events) {
    return events.reduce((acc, event) => {
      const userId = event.userId || 'anonymous';
      if (!acc[userId]) {
        acc[userId] = { total: 0, byCategory: {} };
      }
      acc[userId].total++;
      acc[userId].byCategory[event.category] = (acc[userId].byCategory[event.category] || 0) + 1;
      return acc;
    }, {});
  }
}

module.exports = new AuditLogger();