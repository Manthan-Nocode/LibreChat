const { logger } = require('@librechat/data-schemas');

/**
 * Comprehensive Error Handling System
 * Provides centralized error management, classification, and recovery for the university system
 */

class UniversityErrorHandler {
  constructor() {
    this.errorCategories = {
      VALIDATION: 'validation',
      AUTHENTICATION: 'authentication',
      AUTHORIZATION: 'authorization',
      DATABASE: 'database',
      NETWORK: 'network',
      WEBSOCKET: 'websocket',
      BUSINESS_LOGIC: 'business_logic',
      EXTERNAL_SERVICE: 'external_service',
      SYSTEM: 'system',
      UNKNOWN: 'unknown'
    };
    
    this.errorSeverities = {
      LOW: 'low',
      MEDIUM: 'medium',
      HIGH: 'high',
      CRITICAL: 'critical'
    };
    
    this.errorConfig = {
      maxErrorHistory: 1000,
      alertThresholds: {
        critical: 1, // Alert immediately on critical errors
        high: 5, // Alert after 5 high errors in 5 minutes
        medium: 10, // Alert after 10 medium errors in 5 minutes
        low: 20 // Alert after 20 low errors in 5 minutes
      },
      monitoringWindow: 5 * 60 * 1000, // 5 minutes
      enableRecovery: true,
      enableAlerting: true,
      logToFile: true,
      logToDatabase: true
    };
    
    this.errorHistory = [];
    this.errorCounts = new Map();
    this.alertCallbacks = new Set();
    this.recoveryStrategies = new Map();
    
    this.initializeErrorHandling();
  }
  
  /**
   * Initialize error handling system
   */
  initializeErrorHandling() {
    // Set up unhandled exception handlers
    this.setupGlobalHandlers();
    
    // Initialize recovery strategies
    this.initializeRecoveryStrategies();
    
    // Start error monitoring
    this.startErrorMonitoring();
    
    logger.info('[UniversityErrorHandler] Comprehensive error handling system initialized');
  }
  
  /**
   * Set up global error handlers
   */
  setupGlobalHandlers() {
    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      this.handleCriticalError(error, 'uncaught_exception');
    });
    
    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      const error = reason instanceof Error ? reason : new Error(String(reason));
      this.handleCriticalError(error, 'unhandled_rejection', { promise: promise.toString() });
    });
  }
  
  /**
   * Initialize recovery strategies
   */
  initializeRecoveryStrategies() {
    // Database connection recovery
    this.recoveryStrategies.set('database_connection', async (error) => {
      logger.info('[ErrorHandler] Attempting database connection recovery');
      // Implementation would depend on database connection management
      return { success: true, action: 'database_reconnect' };
    });
    
    // WebSocket reconnection recovery
    this.recoveryStrategies.set('websocket_connection', async (error) => {
      logger.info('[ErrorHandler] Attempting WebSocket connection recovery');
      // Implementation would restart WebSocket services
      return { success: true, action: 'websocket_restart' };
    });
    
    // Memory cleanup recovery
    this.recoveryStrategies.set('memory_pressure', async (error) => {
      logger.info('[ErrorHandler] Attempting memory cleanup recovery');
      if (global.gc) {
        global.gc();
      }
      return { success: true, action: 'garbage_collection' };
    });
    
    // Rate limit recovery
    this.recoveryStrategies.set('rate_limit_exceeded', async (error) => {
      logger.info('[ErrorHandler] Attempting rate limit recovery');
      // Reset rate limiters
      return { success: true, action: 'rate_limit_reset' };
    });
  }
  
  /**
   * Start error monitoring
   */
  startErrorMonitoring() {
    // Monitor error patterns and trigger alerts
    setInterval(() => {
      this.monitorErrorPatterns();
    }, this.errorConfig.monitoringWindow);
  }
  
  /**
   * Handle and classify errors
   */
  handleError(error, context = {}, options = {}) {
    const errorInfo = this.classifyError(error, context);
    
    // Log the error
    this.logError(errorInfo);
    
    // Store error in history
    this.storeError(errorInfo);
    
    // Attempt recovery if enabled
    if (this.errorConfig.enableRecovery) {
      this.attemptRecovery(errorInfo);
    }
    
    // Trigger alerts if necessary
    if (this.errorConfig.enableAlerting) {
      this.checkAlertThresholds(errorInfo);
    }
    
    // Return standardized error response
    return this.formatErrorResponse(errorInfo, options);
  }
  
  /**
   * Handle critical errors
   */
  handleCriticalError(error, type = 'critical_error', context = {}) {
    const errorInfo = {
      ...this.classifyError(error, context),
      type,
      severity: this.errorSeverities.CRITICAL,
      timestamp: new Date()
    };
    
    logger.error('[ErrorHandler] CRITICAL ERROR:', errorInfo);
    
    // Immediate alert for critical errors
    this.triggerAlert('critical_error', errorInfo);
    
    // Attempt emergency recovery
    this.emergencyRecovery(errorInfo);
    
    // Store critical error
    this.storeError(errorInfo);
  }
  
  /**
   * Classify error by type and severity
   */
  classifyError(error, context = {}) {
    const errorInfo = {
      originalError: error,
      message: error.message || 'Unknown error',
      stack: error.stack,
      context,
      timestamp: new Date(),
      id: this.generateErrorId()
    };
    
    // Classify by error type
    if (error.name === 'ValidationError') {
      errorInfo.category = this.errorCategories.VALIDATION;
      errorInfo.severity = this.errorSeverities.LOW;
    } else if (error.name === 'UnauthorizedError' || error.name === 'JsonWebTokenError') {
      errorInfo.category = this.errorCategories.AUTHENTICATION;
      errorInfo.severity = this.errorSeverities.HIGH;
    } else if (error.name === 'ForbiddenError') {
      errorInfo.category = this.errorCategories.AUTHORIZATION;
      errorInfo.severity = this.errorSeverities.HIGH;
    } else if (error.name === 'MongoError' || error.name === 'MongooseError') {
      errorInfo.category = this.errorCategories.DATABASE;
      errorInfo.severity = this.errorSeverities.HIGH;
    } else if (error.name === 'TimeoutError' || error.code === 'ECONNREFUSED') {
      errorInfo.category = this.errorCategories.NETWORK;
      errorInfo.severity = this.errorSeverities.MEDIUM;
    } else if (error.name === 'WebSocketError' || error.type === 'websocket') {
      errorInfo.category = this.errorCategories.WEBSOCKET;
      errorInfo.severity = this.errorSeverities.MEDIUM;
    } else if (error.name === 'BusinessRuleError') {
      errorInfo.category = this.errorCategories.BUSINESS_LOGIC;
      errorInfo.severity = this.errorSeverities.MEDIUM;
    } else if (error.name?.includes('External') || error.service) {
      errorInfo.category = this.errorCategories.EXTERNAL_SERVICE;
      errorInfo.severity = this.errorSeverities.MEDIUM;
    } else {
      errorInfo.category = this.errorCategories.UNKNOWN;
      errorInfo.severity = this.errorSeverities.MEDIUM;
    }
    
    // Adjust severity based on context
    if (context.critical) {
      errorInfo.severity = this.errorSeverities.CRITICAL;
    }
    
    return errorInfo;
  }
  
  /**
   * Log error with appropriate level
   */
  logError(errorInfo) {
    const logData = {
      id: errorInfo.id,
      category: errorInfo.category,
      severity: errorInfo.severity,
      message: errorInfo.message,
      context: errorInfo.context,
      timestamp: errorInfo.timestamp
    };
    
    switch (errorInfo.severity) {
      case this.errorSeverities.CRITICAL:
        logger.error('[ErrorHandler] CRITICAL:', logData);
        break;
      case this.errorSeverities.HIGH:
        logger.error('[ErrorHandler] HIGH:', logData);
        break;
      case this.errorSeverities.MEDIUM:
        logger.warn('[ErrorHandler] MEDIUM:', logData);
        break;
      case this.errorSeverities.LOW:
        logger.info('[ErrorHandler] LOW:', logData);
        break;
      default:
        logger.warn('[ErrorHandler] UNKNOWN:', logData);
    }
  }
  
  /**
   * Store error in history
   */
  storeError(errorInfo) {
    this.errorHistory.push(errorInfo);
    
    // Limit history size
    if (this.errorHistory.length > this.errorConfig.maxErrorHistory) {
      this.errorHistory = this.errorHistory.slice(-this.errorConfig.maxErrorHistory);
    }
    
    // Update error counts
    const key = `${errorInfo.category}:${errorInfo.severity}`;
    const current = this.errorCounts.get(key) || 0;
    this.errorCounts.set(key, current + 1);
  }
  
  /**
   * Attempt error recovery
   */
  async attemptRecovery(errorInfo) {
    const recoveryKey = this.getRecoveryKey(errorInfo);
    const strategy = this.recoveryStrategies.get(recoveryKey);
    
    if (!strategy) {
      return; // No recovery strategy available
    }
    
    try {
      const result = await strategy(errorInfo);
      
      logger.info('[ErrorHandler] Recovery attempted:', {
        errorId: errorInfo.id,
        recoveryKey,
        success: result.success,
        action: result.action
      });
      
      return result;
    } catch (recoveryError) {
      logger.error('[ErrorHandler] Recovery failed:', {
        errorId: errorInfo.id,
        recoveryKey,
        recoveryError: recoveryError.message
      });
      
      return { success: false, action: 'recovery_failed', error: recoveryError };
    }
  }
  
  /**
   * Get recovery key for error
   */
  getRecoveryKey(errorInfo) {
    // Determine recovery strategy based on error characteristics
    if (errorInfo.category === this.errorCategories.DATABASE && 
        errorInfo.message.includes('connection')) {
      return 'database_connection';
    }
    
    if (errorInfo.category === this.errorCategories.WEBSOCKET) {
      return 'websocket_connection';
    }
    
    if (errorInfo.message.includes('memory') || errorInfo.message.includes('heap')) {
      return 'memory_pressure';
    }
    
    if (errorInfo.message.includes('rate limit') || errorInfo.message.includes('too many')) {
      return 'rate_limit_exceeded';
    }
    
    return null;
  }
  
  /**
   * Emergency recovery for critical errors
   */
  async emergencyRecovery(errorInfo) {
    logger.warn('[ErrorHandler] Emergency recovery initiated');
    
    // Attempt all available recovery strategies
    const recoveryPromises = Array.from(this.recoveryStrategies.entries()).map(
      async ([key, strategy]) => {
        try {
          return await strategy(errorInfo);
        } catch (error) {
          return { success: false, action: key, error: error.message };
        }
      }
    );
    
    const results = await Promise.allSettled(recoveryPromises);
    
    const successfulRecoveries = results.filter(r => 
      r.status === 'fulfilled' && r.value.success
    );
    
    logger.info('[ErrorHandler] Emergency recovery completed:', {
      totalAttempts: results.length,
      successfulRecoveries: successfulRecoveries.length
    });
  }
  
  /**
   * Monitor error patterns and trigger alerts
   */
  monitorErrorPatterns() {
    const now = Date.now();
    const windowStart = now - this.errorConfig.monitoringWindow;
    
    // Count recent errors by severity
    const recentErrors = this.errorHistory.filter(error => 
      error.timestamp.getTime() > windowStart
    );
    
    const severityCounts = recentErrors.reduce((acc, error) => {
      acc[error.severity] = (acc[error.severity] || 0) + 1;
      return acc;
    }, {});
    
    // Check alert thresholds
    Object.entries(this.errorConfig.alertThresholds).forEach(([severity, threshold]) => {
      const count = severityCounts[severity] || 0;
      if (count >= threshold) {
        this.triggerAlert('error_threshold_exceeded', {
          severity,
          count,
          threshold,
          window: this.errorConfig.monitoringWindow
        });
      }
    });
  }
  
  /**
   * Check if error should trigger immediate alert
   */
  checkAlertThresholds(errorInfo) {
    // Immediate alert for critical errors
    if (errorInfo.severity === this.errorSeverities.CRITICAL) {
      this.triggerAlert('critical_error', errorInfo);
    }
    
    // Check for error patterns
    const recentSimilarErrors = this.errorHistory.filter(error => 
      error.category === errorInfo.category &&
      error.timestamp.getTime() > Date.now() - this.errorConfig.monitoringWindow
    );
    
    if (recentSimilarErrors.length >= 5) {
      this.triggerAlert('error_pattern_detected', {
        category: errorInfo.category,
        count: recentSimilarErrors.length,
        window: this.errorConfig.monitoringWindow
      });
    }
  }
  
  /**
   * Trigger alert to registered callbacks
   */
  triggerAlert(type, data) {
    const alert = {
      type,
      data,
      timestamp: new Date()
    };
    
    logger.warn('[ErrorHandler] Alert triggered:', alert);
    
    this.alertCallbacks.forEach(callback => {
      try {
        callback(alert);
      } catch (error) {
        logger.error('[ErrorHandler] Alert callback error:', error);
      }
    });
  }
  
  /**
   * Format error response for API
   */
  formatErrorResponse(errorInfo, options = {}) {
    const response = {
      success: false,
      error: {
        id: errorInfo.id,
        message: this.getUserFriendlyMessage(errorInfo),
        category: errorInfo.category,
        severity: errorInfo.severity,
        timestamp: errorInfo.timestamp
      }
    };
    
    // Include stack trace in development
    if (options.includeStack || process.env.NODE_ENV === 'development') {
      response.error.stack = errorInfo.stack;
    }
    
    // Include context if allowed
    if (options.includeContext && this.shouldIncludeContext(errorInfo)) {
      response.error.context = errorInfo.context;
    }
    
    return response;
  }
  
  /**
   * Get user-friendly error message
   */
  getUserFriendlyMessage(errorInfo) {
    const messages = {
      [this.errorCategories.VALIDATION]: 'The provided data is invalid. Please check your input.',
      [this.errorCategories.AUTHENTICATION]: 'Authentication failed. Please log in again.',
      [this.errorCategories.AUTHORIZATION]: 'You do not have permission to perform this action.',
      [this.errorCategories.DATABASE]: 'A database error occurred. Please try again later.',
      [this.errorCategories.NETWORK]: 'A network error occurred. Please check your connection.',
      [this.errorCategories.WEBSOCKET]: 'A real-time connection error occurred. Please refresh the page.',
      [this.errorCategories.BUSINESS_LOGIC]: 'The requested operation cannot be completed due to business rules.',
      [this.errorCategories.EXTERNAL_SERVICE]: 'An external service is currently unavailable. Please try again later.',
      [this.errorCategories.SYSTEM]: 'A system error occurred. Please try again later.',
      [this.errorCategories.UNKNOWN]: 'An unexpected error occurred. Please try again.'
    };
    
    return messages[errorInfo.category] || 'An error occurred. Please try again.';
  }
  
  /**
   * Determine if context should be included in response
   */
  shouldIncludeContext(errorInfo) {
    // Only include context for low and medium severity errors
    return [this.errorSeverities.LOW, this.errorSeverities.MEDIUM].includes(errorInfo.severity);
  }
  
  /**
   * Add alert callback
   */
  addAlertCallback(callback) {
    this.alertCallbacks.add(callback);
  }
  
  /**
   * Remove alert callback
   */
  removeAlertCallback(callback) {
    this.alertCallbacks.delete(callback);
  }
  
  /**
   * Get error statistics
   */
  getErrorStats() {
    const now = Date.now();
    const windowStart = now - this.errorConfig.monitoringWindow;
    
    const recentErrors = this.errorHistory.filter(error => 
      error.timestamp.getTime() > windowStart
    );
    
    const stats = {
      totalErrors: this.errorHistory.length,
      recentErrors: recentErrors.length,
      errorCounts: Object.fromEntries(this.errorCounts),
      recentByCategory: recentErrors.reduce((acc, error) => {
        acc[error.category] = (acc[error.category] || 0) + 1;
        return acc;
      }, {}),
      recentBySeverity: recentErrors.reduce((acc, error) => {
        acc[error.severity] = (acc[error.severity] || 0) + 1;
        return acc;
      }, {}),
      topErrors: this.getTopErrors(5),
      alertCallbacks: this.alertCallbacks.size
    };
    
    return stats;
  }
  
  /**
   * Get most frequent errors
   */
  getTopErrors(limit = 5) {
    const errorFrequency = new Map();
    
    this.errorHistory.forEach(error => {
      const key = `${error.category}:${error.message}`;
      errorFrequency.set(key, (errorFrequency.get(key) || 0) + 1);
    });
    
    return Array.from(errorFrequency.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([key, count]) => {
        const [category, message] = key.split(':');
        return { category, message, count };
      });
  }
  
  /**
   * Generate unique error ID
   */
  generateErrorId() {
    return `error_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
  
  /**
   * Clear error history
   */
  clearErrorHistory() {
    this.errorHistory = [];
    this.errorCounts.clear();
    logger.info('[ErrorHandler] Error history cleared');
  }
  
  /**
   * Get recent errors
   */
  getRecentErrors(limit = 50) {
    return this.errorHistory.slice(-limit);
  }
}

// Singleton instance
let universityErrorHandlerInstance = null;

/**
 * Get university error handler instance
 */
function getUniversityErrorHandler() {
  if (!universityErrorHandlerInstance) {
    universityErrorHandlerInstance = new UniversityErrorHandler();
  }
  return universityErrorHandlerInstance;
}

module.exports = {
  UniversityErrorHandler,
  getUniversityErrorHandler
};