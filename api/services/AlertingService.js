const { logger } = require('~/config');
const AuditService = require('./AuditService');

/**
 * Alerting Service
 * Provides comprehensive alerting for system events, errors, and metrics
 */
class AlertingService {
  constructor() {
    this.alerts = new Map();
    this.alertRules = new Map();
    this.alertHistory = [];
    this.subscribers = new Map();
    
    this.initializeDefaultRules();
  }

  /**
   * Initialize default alert rules
   */
  initializeDefaultRules() {
    // Error rate alerts
    this.addAlertRule('high_error_rate', {
      condition: (metrics) => metrics.errorRate > 10, // 10% error rate
      severity: 'HIGH',
      message: 'High error rate detected',
      cooldown: 300000 // 5 minutes
    });

    // Response time alerts
    this.addAlertRule('slow_response', {
      condition: (metrics) => metrics.avgResponseTime > 5000, // 5 seconds
      severity: 'MEDIUM',
      message: 'Slow response time detected',
      cooldown: 300000
    });

    // Database connection alerts
    this.addAlertRule('db_connection_error', {
      condition: (metrics) => metrics.dbConnectionErrors > 5,
      severity: 'CRITICAL',
      message: 'Database connection errors detected',
      cooldown: 60000 // 1 minute
    });

    // Memory usage alerts
    this.addAlertRule('high_memory_usage', {
      condition: (metrics) => metrics.memoryUsage > 90, // 90%
      severity: 'HIGH',
      message: 'High memory usage detected',
      cooldown: 300000
    });

    // Authentication failure alerts
    this.addAlertRule('auth_failures', {
      condition: (metrics) => metrics.authFailures > 10,
      severity: 'HIGH',
      message: 'High authentication failure rate detected',
      cooldown: 180000 // 3 minutes
    });

    // Budget alerts
    this.addAlertRule('budget_threshold', {
      condition: (metrics) => metrics.budgetUsage > 80, // 80%
      severity: 'MEDIUM',
      message: 'Budget threshold exceeded',
      cooldown: 3600000 // 1 hour
    });

    // API quota alerts
    this.addAlertRule('api_quota_exceeded', {
      condition: (metrics) => metrics.apiQuotaUsage > 90, // 90%
      severity: 'HIGH',
      message: 'API quota threshold exceeded',
      cooldown: 3600000
    });
  }

  /**
   * Add alert rule
   */
  addAlertRule(name, rule) {
    this.alertRules.set(name, {
      ...rule,
      name,
      lastTriggered: null,
      enabled: true
    });
  }

  /**
   * Remove alert rule
   */
  removeAlertRule(name) {
    this.alertRules.delete(name);
  }

  /**
   * Check metrics against alert rules
   */
  async checkMetrics(metrics) {
    const triggeredAlerts = [];

    for (const [ruleName, rule] of this.alertRules.entries()) {
      if (!rule.enabled) continue;

      // Check cooldown
      if (rule.lastTriggered && Date.now() - rule.lastTriggered < rule.cooldown) {
        continue;
      }

      // Check condition
      if (rule.condition(metrics)) {
        const alert = await this.triggerAlert(ruleName, rule, metrics);
        if (alert) {
          triggeredAlerts.push(alert);
          rule.lastTriggered = Date.now();
        }
      }
    }

    return triggeredAlerts;
  }

  /**
   * Trigger alert
   */
  async triggerAlert(ruleName, rule, metrics) {
    const alertId = `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const alert = {
      id: alertId,
      ruleName,
      severity: rule.severity,
      message: rule.message,
      metrics,
      timestamp: new Date().toISOString(),
      resolved: false,
      acknowledged: false
    };

    // Store alert
    this.alerts.set(alertId, alert);
    this.alertHistory.push(alert);

    // Keep history manageable
    if (this.alertHistory.length > 1000) {
      this.alertHistory = this.alertHistory.slice(-500);
    }

    // Log alert
    logger.warn('[AlertingService] Alert triggered:', alert);

    // Log to audit system
    await AuditService.logAction({
      userId: 'system',
      userEmail: 'system',
      userRole: 'system',
      action: 'ALERT_TRIGGERED',
      resourceType: 'SYSTEM',
      description: alert.message,
      ipAddress: 'system',
      result: 'ALERT',
      severity: alert.severity,
      metadata: {
        alertId,
        ruleName,
        metrics
      }
    });

    // Notify subscribers
    await this.notifySubscribers(alert);

    return alert;
  }

  /**
   * Create custom alert
   */
  async createAlert(options) {
    const {
      message,
      severity = 'MEDIUM',
      type = 'custom',
      metadata = {},
      userId = 'system'
    } = options;

    const alertId = `custom_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const alert = {
      id: alertId,
      ruleName: 'custom',
      severity,
      message,
      type,
      metadata,
      userId,
      timestamp: new Date().toISOString(),
      resolved: false,
      acknowledged: false
    };

    // Store alert
    this.alerts.set(alertId, alert);
    this.alertHistory.push(alert);

    logger.info('[AlertingService] Custom alert created:', alert);

    // Notify subscribers
    await this.notifySubscribers(alert);

    return alert;
  }

  /**
   * Resolve alert
   */
  async resolveAlert(alertId, userId) {
    const alert = this.alerts.get(alertId);
    if (!alert) {
      throw new Error('Alert not found');
    }

    alert.resolved = true;
    alert.resolvedAt = new Date().toISOString();
    alert.resolvedBy = userId;

    logger.info('[AlertingService] Alert resolved:', alert);

    // Log to audit system
    await AuditService.logAction({
      userId,
      userEmail: userId,
      userRole: 'admin',
      action: 'ALERT_RESOLVED',
      resourceType: 'SYSTEM',
      description: `Alert resolved: ${alert.message}`,
      ipAddress: 'system',
      result: 'SUCCESS',
      severity: alert.severity,
      metadata: {
        alertId,
        ruleName: alert.ruleName
      }
    });

    // Notify subscribers
    await this.notifySubscribers(alert);

    return alert;
  }

  /**
   * Acknowledge alert
   */
  async acknowledgeAlert(alertId, userId) {
    const alert = this.alerts.get(alertId);
    if (!alert) {
      throw new Error('Alert not found');
    }

    alert.acknowledged = true;
    alert.acknowledgedAt = new Date().toISOString();
    alert.acknowledgedBy = userId;

    logger.info('[AlertingService] Alert acknowledged:', alert);

    // Notify subscribers
    await this.notifySubscribers(alert);

    return alert;
  }

  /**
   * Get active alerts
   */
  getActiveAlerts() {
    return Array.from(this.alerts.values()).filter(alert => !alert.resolved);
  }

  /**
   * Get alert history
   */
  getAlertHistory(limit = 100, offset = 0) {
    return this.alertHistory
      .slice(-limit - offset, -offset || undefined)
      .reverse();
  }

  /**
   * Get alerts by severity
   */
  getAlertsBySeverity(severity) {
    return Array.from(this.alerts.values())
      .filter(alert => alert.severity === severity && !alert.resolved);
  }

  /**
   * Get alert statistics
   */
  getAlertStats() {
    const activeAlerts = Array.from(this.alerts.values()).filter(alert => !alert.resolved);
    
    const stats = {
      totalActive: activeAlerts.length,
      bySeverity: {
        CRITICAL: 0,
        HIGH: 0,
        MEDIUM: 0,
        LOW: 0
      },
      byType: {},
      totalHistory: this.alertHistory.length,
      rules: {
        total: this.alertRules.size,
        enabled: Array.from(this.alertRules.values()).filter(rule => rule.enabled).length
      }
    };

    activeAlerts.forEach(alert => {
      stats.bySeverity[alert.severity] = (stats.bySeverity[alert.severity] || 0) + 1;
      stats.byType[alert.type] = (stats.byType[alert.type] || 0) + 1;
    });

    return stats;
  }

  /**
   * Subscribe to alerts
   */
  subscribeAlerts(subscriberId, callback) {
    this.subscribers.set(subscriberId, callback);
    
    // Return unsubscribe function
    return () => {
      this.subscribers.delete(subscriberId);
    };
  }

  /**
   * Notify subscribers of alert
   */
  async notifySubscribers(alert) {
    for (const [subscriberId, callback] of this.subscribers.entries()) {
      try {
        await callback(alert);
      } catch (error) {
        logger.error('[AlertingService] Failed to notify subscriber:', subscriberId, error);
      }
    }
  }

  /**
   * Send email alert
   */
  async sendEmailAlert(alert, recipients) {
    // Implementation would depend on email service
    logger.info('[AlertingService] Email alert sent to:', recipients, alert);
  }

  /**
   * Send Slack alert
   */
  async sendSlackAlert(alert, webhookUrl) {
    // Implementation would depend on Slack integration
    logger.info('[AlertingService] Slack alert sent:', alert);
  }

  /**
   * Create system health alert
   */
  async createSystemHealthAlert(healthStatus) {
    if (healthStatus.status === 'healthy') return;

    const severity = healthStatus.status === 'degraded' ? 'MEDIUM' : 'CRITICAL';
    
    return await this.createAlert({
      message: `System health status: ${healthStatus.status}`,
      severity,
      type: 'system_health',
      metadata: {
        healthStatus,
        issues: healthStatus.issues || []
      }
    });
  }

  /**
   * Create security alert
   */
  async createSecurityAlert(securityEvent) {
    return await this.createAlert({
      message: `Security event detected: ${securityEvent.type}`,
      severity: 'HIGH',
      type: 'security',
      metadata: {
        securityEvent
      }
    });
  }

  /**
   * Create performance alert
   */
  async createPerformanceAlert(performanceMetrics) {
    const issues = [];
    
    if (performanceMetrics.responseTime > 5000) {
      issues.push('High response time');
    }
    
    if (performanceMetrics.errorRate > 5) {
      issues.push('High error rate');
    }
    
    if (performanceMetrics.memoryUsage > 80) {
      issues.push('High memory usage');
    }

    if (issues.length === 0) return;

    return await this.createAlert({
      message: `Performance issues detected: ${issues.join(', ')}`,
      severity: 'MEDIUM',
      type: 'performance',
      metadata: {
        issues,
        metrics: performanceMetrics
      }
    });
  }

  /**
   * Create budget alert
   */
  async createBudgetAlert(budgetData) {
    const { department, usage, limit, percentage } = budgetData;
    
    return await this.createAlert({
      message: `Budget alert for ${department}: ${percentage.toFixed(1)}% used`,
      severity: percentage > 90 ? 'HIGH' : 'MEDIUM',
      type: 'budget',
      metadata: {
        department,
        usage,
        limit,
        percentage
      }
    });
  }

  /**
   * Clear old alerts
   */
  clearOldAlerts(olderThanDays = 30) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);
    
    const alertsToDelete = [];
    
    for (const [alertId, alert] of this.alerts.entries()) {
      if (new Date(alert.timestamp) < cutoffDate && alert.resolved) {
        alertsToDelete.push(alertId);
      }
    }
    
    alertsToDelete.forEach(alertId => {
      this.alerts.delete(alertId);
    });
    
    logger.info(`[AlertingService] Cleared ${alertsToDelete.length} old alerts`);
  }

  /**
   * Export alerts data
   */
  exportAlerts(format = 'json') {
    const data = {
      alerts: Array.from(this.alerts.values()),
      history: this.alertHistory,
      rules: Array.from(this.alertRules.values()),
      stats: this.getAlertStats(),
      exportedAt: new Date().toISOString()
    };

    if (format === 'json') {
      return JSON.stringify(data, null, 2);
    }

    return data;
  }
}

// Create singleton instance
const alertingService = new AlertingService();

module.exports = alertingService;