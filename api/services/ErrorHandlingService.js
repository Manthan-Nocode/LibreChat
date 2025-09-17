const { logger } = require('~/config');
const AuditService = require('../services/AuditService');

/**
 * Centralized Error Handling Service
 * Provides structured error logging, alerting, and recovery
 */
class ErrorHandlingService {
  constructor() {
    this.errorCounts = new Map();
    this.alertThresholds = {
      low: 10,
      medium: 50,
      high: 100,
      critical: 500
    };
    this.errorWindowMs = 60000; // 1 minute window
  }

  /**
   * Log error with structured data
   */
  async logError(error, context = {}) {
    const errorKey = this.getErrorKey(error, context);
    const now = Date.now();
    
    // Update error count
    if (!this.errorCounts.has(errorKey)) {
      this.errorCounts.set(errorKey, {
        count: 0,
        firstSeen: now,
        lastSeen: now,
        contexts: new Set()
      });
    }
    
    const errorData = this.errorCounts.get(errorKey);
    errorData.count++;
    errorData.lastSeen = now;
    errorData.contexts.add(JSON.stringify(context));
    
    // Log to console
    logger.error('[ErrorHandlingService]', {
      error: error.message,
      stack: error.stack,
      context,
      count: errorData.count,
      timestamp: new Date().toISOString()
    });
    
    // Check for alerting
    await this.checkAlertThreshold(errorKey, errorData, error, context);
    
    // Log to audit system for critical errors
    if (this.isCriticalError(error, context)) {
      await this.logCriticalErrorToAudit(error, context);
    }
    
    return errorKey;
  }

  /**
   * Get error key for tracking
   */
  getErrorKey(error, context) {
    const location = context.location || 'unknown';
    const errorType = error.constructor.name;
    const endpoint = context.endpoint || 'unknown';
    return `${location}:${errorType}:${endpoint}`;
  }

  /**
   * Check if error should trigger alert
   */
  async checkAlertThreshold(errorKey, errorData, error, context) {
    const timeSinceFirstSeen = Date.now() - errorData.firstSeen;
    
    // Check if error count exceeds threshold within time window
    if (timeSinceFirstSeen <= this.errorWindowMs) {
      const threshold = this.getThresholdForError(error, context);
      
      if (errorData.count >= threshold) {
        await this.triggerAlert(errorKey, errorData, error, context, threshold);
      }
    }
  }

  /**
   * Get alert threshold based on error severity
   */
  getThresholdForError(error, context) {
    if (error.statusCode >= 500) return this.alertThresholds.critical;
    if (error.statusCode >= 400) return this.alertThresholds.high;
    if (context.endpoint?.includes('/admin')) return this.alertThresholds.medium;
    return this.alertThresholds.low;
  }

  /**
   * Trigger error alert
   */
  async triggerAlert(errorKey, errorData, error, context, threshold) {
    const alert = {
      id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: 'error',
      severity: this.getAlertSeverity(threshold),
      errorKey,
      message: `High error rate detected: ${errorKey}`,
      details: {
        errorCount: errorData.count,
        timeWindow: `${this.errorWindowMs / 1000}s`,
        error: error.message,
        location: context.location,
        endpoint: context.endpoint,
        uniqueContexts: errorData.contexts.size
      },
      timestamp: new Date().toISOString(),
      resolved: false
    };

    logger.warn('[ErrorHandlingService] Alert triggered:', alert);
    
    // Log to audit system
    await AuditService.logAction({
      userId: context.userId || 'system',
      userEmail: context.userEmail || 'system',
      userRole: context.userRole || 'system',
      action: 'ERROR_ALERT',
      resourceType: 'SYSTEM',
      description: alert.message,
      ipAddress: context.ipAddress,
      result: 'ALERT',
      severity: alert.severity,
      metadata: {
        alertId: alert.id,
        errorKey,
        errorCount: errorData.count,
        threshold
      }
    });

    // Here you could integrate with external alerting systems
    // like Slack, email, PagerDuty, etc.
  }

  /**
   * Get alert severity based on threshold
   */
  getAlertSeverity(threshold) {
    if (threshold >= this.alertThresholds.critical) return 'CRITICAL';
    if (threshold >= this.alertThresholds.high) return 'HIGH';
    if (threshold >= this.alertThresholds.medium) return 'MEDIUM';
    return 'LOW';
  }

  /**
   * Check if error is critical
   */
  isCriticalError(error, context) {
    return (
      error.statusCode >= 500 ||
      error.message.includes('database') ||
      error.message.includes('authentication') ||
      error.message.includes('authorization') ||
      context.endpoint?.includes('/admin') ||
      context.endpoint?.includes('/auth')
    );
  }

  /**
   * Log critical error to audit system
   */
  async logCriticalErrorToAudit(error, context) {
    await AuditService.logAction({
      userId: context.userId || 'system',
      userEmail: context.userEmail || 'system',
      userRole: context.userRole || 'system',
      action: 'CRITICAL_ERROR',
      resourceType: 'SYSTEM',
      description: `Critical error: ${error.message}`,
      ipAddress: context.ipAddress,
      result: 'FAILURE',
      severity: 'CRITICAL',
      metadata: {
        error: error.message,
        stack: error.stack,
        location: context.location,
        endpoint: context.endpoint,
        statusCode: error.statusCode
      }
    });
  }

  /**
   * Get error statistics
   */
  getErrorStats() {
    const stats = {
      totalErrorTypes: this.errorCounts.size,
      errors: Array.from(this.errorCounts.entries()).map(([key, data]) => ({
        key,
        count: data.count,
        firstSeen: new Date(data.firstSeen).toISOString(),
        lastSeen: new Date(data.lastSeen).toISOString(),
        uniqueContexts: data.contexts.size
      })),
      thresholds: this.alertThresholds,
      timeWindow: `${this.errorWindowMs / 1000}s`
    };
    
    // Sort by error count
    stats.errors.sort((a, b) => b.count - a.count);
    
    return stats;
  }

  /**
   * Reset error counts
   */
  resetErrorCounts() {
    this.errorCounts.clear();
    logger.info('[ErrorHandlingService] Error counts reset');
  }

  /**
   * Get errors for specific endpoint
   */
  getEndpointErrors(endpoint) {
    const endpointErrors = [];
    
    for (const [key, data] of this.errorCounts.entries()) {
      if (key.includes(`:${endpoint}:`)) {
        endpointErrors.push({
          key,
          count: data.count,
          firstSeen: new Date(data.firstSeen).toISOString(),
          lastSeen: new Date(data.lastSeen).toISOString(),
          uniqueContexts: data.contexts.size
        });
      }
    }
    
    return endpointErrors.sort((a, b) => b.count - a.count);
  }

  /**
   * Create error recovery strategy
   */
  createRecoveryStrategy(error, context) {
    const strategies = {
      'Database connection error': {
        action: 'retry_with_backoff',
        maxRetries: 3,
        backoffMs: 1000
      },
      'Authentication failed': {
        action: 'refresh_token',
        maxRetries: 1
      },
      'Rate limit exceeded': {
        action: 'wait_and_retry',
        waitMs: 5000
      },
      'Network timeout': {
        action: 'retry_with_timeout',
        maxRetries: 2,
        timeoutMs: 30000
      }
    };

    const errorType = error.message.toLowerCase();
    
    for (const [pattern, strategy] of Object.entries(strategies)) {
      if (errorType.includes(pattern.toLowerCase())) {
        return {
          ...strategy,
          error,
          context
        };
      }
    }

    return {
      action: 'log_and_continue',
      error,
      context
    };
  }

  /**
   * Execute recovery strategy
   */
  async executeRecovery(strategy) {
    logger.info('[ErrorHandlingService] Executing recovery strategy:', strategy.action);
    
    switch (strategy.action) {
      case 'retry_with_backoff':
        return await this.retryWithBackoff(strategy);
      case 'refresh_token':
        return await this.refreshToken(strategy);
      case 'wait_and_retry':
        return await this.waitAndRetry(strategy);
      case 'retry_with_timeout':
        return await this.retryWithTimeout(strategy);
      default:
        logger.warn('[ErrorHandlingService] No recovery action for:', strategy.action);
        return null;
    }
  }

  /**
   * Retry with exponential backoff
   */
  async retryWithBackoff(strategy) {
    const { error, context, maxRetries, backoffMs } = strategy;
    
    for (let i = 0; i < maxRetries; i++) {
      try {
        await new Promise(resolve => setTimeout(resolve, backoffMs * Math.pow(2, i)));
        // Retry the original operation
        return await this.retryOperation(context);
      } catch (retryError) {
        if (i === maxRetries - 1) {
          throw retryError;
        }
      }
    }
  }

  /**
   * Refresh token and retry
   */
  async refreshToken(strategy) {
    // Implementation would depend on auth system
    logger.info('[ErrorHandlingService] Refreshing token and retrying');
    // Token refresh logic here
    return await this.retryOperation(strategy.context);
  }

  /**
   * Wait and retry
   */
  async waitAndRetry(strategy) {
    const { context, waitMs } = strategy;
    await new Promise(resolve => setTimeout(resolve, waitMs));
    return await this.retryOperation(context);
  }

  /**
   * Retry with timeout
   */
  async retryWithTimeout(strategy) {
    const { context, maxRetries, timeoutMs } = strategy;
    
    for (let i = 0; i < maxRetries; i++) {
      try {
        const timeoutPromise = new Promise((_, reject) => {
          setTimeout(() => reject(new Error('Operation timeout')), timeoutMs);
        });
        
        const operationPromise = this.retryOperation(context);
        
        return await Promise.race([operationPromise, timeoutPromise]);
      } catch (retryError) {
        if (i === maxRetries - 1) {
          throw retryError;
        }
      }
    }
  }

  /**
   * Retry original operation
   */
  async retryOperation(context) {
    // This would need to be implemented based on the specific operation
    // For now, just throw the original error
    throw new Error('Retry operation not implemented');
  }
}

// Create singleton instance
const errorHandlingService = new ErrorHandlingService();

module.exports = errorHandlingService;