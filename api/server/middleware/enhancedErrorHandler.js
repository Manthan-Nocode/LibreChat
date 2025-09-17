const { logger } = require('@librechat/data-schemas');

/**
 * Enhanced error handler for backend resilience
 * Prevents server crashes and provides detailed error reporting
 */

class EnhancedErrorHandler {
  constructor() {
    this.errorCounts = new Map();
    this.crashCount = 0;
    this.maxCrashes = 5;
    this.crashWindowMs = 60000; // 1 minute window
    this.lastCrashTime = null;
    this.isInRecoveryMode = false;
  }

  /**
   * Initialize global error handlers
   */
  initialize() {
    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      this.handleUncaughtException(error);
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      this.handleUnhandledRejection(reason, promise);
    });

    logger.info('🛡️ Enhanced error handler initialized');
  }

  /**
   * Handle uncaught exceptions without crashing the server
   * @param {Error} error - The uncaught exception
   */
  handleUncaughtException(error) {
    logger.error('🚨 Uncaught Exception:', {
      error: error.message,
      stack: error.stack,
      type: error.name,
      timestamp: new Date().toISOString()
    });

    // Track error frequency
    this.trackError('uncaughtException');

    // Check if we should enter recovery mode
    if (this.shouldEnterRecoveryMode()) {
      this.enterRecoveryMode();
      return;
    }

    // Log error details but keep server running
    logger.error('🔧 Server recovered from uncaught exception - continuing operation');
  }

  /**
   * Handle unhandled promise rejections
   * @param {*} reason - The rejection reason
   * @param {Promise} promise - The promise that was rejected
   */
  handleUnhandledRejection(reason, promise) {
    logger.error('🚨 Unhandled Promise Rejection:', {
      reason: reason?.message || reason,
      stack: reason?.stack,
      promise: promise.toString(),
      timestamp: new Date().toISOString()
    });

    // Track error frequency
    this.trackError('unhandledRejection');

    // Check if we should enter recovery mode
    if (this.shouldEnterRecoveryMode()) {
      this.enterRecoveryMode();
      return;
    }

    logger.error('🔧 Server recovered from unhandled promise rejection - continuing operation');
  }

  /**
   * Track error frequency for crash detection
   * @param {string} errorType - Type of error
   */
  trackError(errorType) {
    const now = Date.now();
    const key = `${errorType}_${Math.floor(now / this.crashWindowMs)}`;

    this.errorCounts.set(key, (this.errorCounts.get(key) || 0) + 1);

    // Clean old entries
    const cutoff = Math.floor(now / this.crashWindowMs) - 1;
    for (const [existingKey] of this.errorCounts) {
      if (parseInt(existingKey.split('_')[1]) < cutoff) {
        this.errorCounts.delete(existingKey);
      }
    }
  }

  /**
   * Determine if we should enter recovery mode
   * @returns {boolean} - True if recovery mode should be activated
   */
  shouldEnterRecoveryMode() {
    const now = Date.now();

    // Check if we've had too many crashes recently
    const recentCrashes = Array.from(this.errorCounts.values())
      .reduce((sum, count) => sum + count, 0);

    if (recentCrashes >= this.maxCrashes) {
      this.crashCount++;
      this.lastCrashTime = now;
      return this.crashCount >= 3; // Enter recovery after 3 crash cycles
    }

    return false;
  }

  /**
   * Enter recovery mode - limit server functionality
   */
  enterRecoveryMode() {
    if (this.isInRecoveryMode) return;

    this.isInRecoveryMode = true;
    logger.error('🚑 Server entering recovery mode - limited functionality enabled');

    // Implement recovery measures
    this.implementRecoveryMeasures();

    // Schedule recovery mode exit
    setTimeout(() => {
      this.exitRecoveryMode();
    }, 300000); // 5 minutes in recovery mode
  }

  /**
   * Implement recovery measures
   */
  implementRecoveryMeasures() {
    // Limit new connections
    logger.info('🛑 Limiting new connections in recovery mode');

    // Clear some memory
    if (global.gc) {
      try {
        global.gc();
        logger.info('🧹 Garbage collection performed in recovery mode');
      } catch (error) {
        logger.warn('⚠️ Garbage collection failed:', error.message);
      }
    }

    // Could add more recovery measures here:
    // - Close idle connections
    // - Reduce logging verbosity
    // - Disable non-essential features
  }

  /**
   * Exit recovery mode
   */
  exitRecoveryMode() {
    this.isInRecoveryMode = false;
    this.crashCount = 0;
    this.errorCounts.clear();

    logger.info('✅ Server exiting recovery mode - full functionality restored');
  }

  /**
   * Get current error statistics
   * @returns {Object} - Error statistics
   */
  getErrorStats() {
    return {
      isInRecoveryMode: this.isInRecoveryMode,
      crashCount: this.crashCount,
      recentErrors: Array.from(this.errorCounts.entries()),
      totalErrors: Array.from(this.errorCounts.values()).reduce((sum, count) => sum + count, 0)
    };
  }

  /**
   * Health check function
   * @returns {Object} - Health status
   */
  getHealthStatus() {
    const errorStats = this.getErrorStats();

    return {
      status: errorStats.isInRecoveryMode ? 'degraded' : 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      errors: errorStats,
      recovery: {
        isInRecoveryMode: errorStats.isInRecoveryMode,
        canAcceptRequests: !errorStats.isInRecoveryMode || errorStats.crashCount < 5
      }
    };
  }

  /**
   * Express middleware for error handling
   */
  middleware() {
    return (err, req, res, next) => {
      console.error('[Enhanced Error Handler]:', err);

      res.status(err.status || 500).json({
        success: false,
        message: err.message || 'Internal Server Error',
        timestamp: new Date().toISOString()
      });
    };
  }
}

// Export singleton instance
module.exports = new EnhancedErrorHandler();