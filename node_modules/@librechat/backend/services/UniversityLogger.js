const winston = require('winston');
const path = require('path');

class ExtensionLabsLogger {
  constructor() {
    // Define log format
    const logFormat = winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.json()
    );

    // Define development format
    const developmentFormat = winston.format.combine(
      winston.format.colorize(),
      winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
        let log = `${timestamp} [${level}]: ${message}`;
        if (Object.keys(meta).length > 0) {
          log += ` ${JSON.stringify(meta)}`;
        }
        if (stack) {
          log += `\n${stack}`;
        }
        return log;
      })
    );

    // Create logger
    this.logger = winston.createLogger({
      level: process.env.LOG_LEVEL || 'info',
      format: logFormat,
      defaultMeta: { service: 'ExtensionLabs-admin' },
      transports: [
        // Error logs
        new winston.transports.File({
          filename: path.join(process.cwd(), 'logs', 'ExtensionLabs-error.log'),
          level: 'error',
          maxsize: 5242880, // 5MB
          maxFiles: 5,
          tailable: true
        }),
        // Combined logs
        new winston.transports.File({
          filename: path.join(process.cwd(), 'logs', 'ExtensionLabs-combined.log'),
          maxsize: 5242880, // 5MB
          maxFiles: 5,
          tailable: true
        }),
        // Admin action logs
        new winston.transports.File({
          filename: path.join(process.cwd(), 'logs', 'ExtensionLabs-admin-actions.log'),
          level: 'info',
          maxsize: 5242880, // 5MB
          maxFiles: 10,
          tailable: true,
          format: logFormat
        })
      ]
    });

    // Add console transport for development
    if (process.env.NODE_ENV !== 'production') {
      this.logger.add(new winston.transports.Console({
        format: developmentFormat
      }));
    }

    // Performance metrics
    this.metrics = {
      requestCount: 0,
      errorCount: 0,
      responseTimes: [],
      slowRequests: 0,
      cacheHits: 0,
      cacheMisses: 0
    };

    this.initializeMetricsCollection();
  }

  initializeMetricsCollection() {
    // Collect metrics every minute
    setInterval(() => {
      this.logMetrics();
    }, 60000);
  }

  // Admin action logging
  logAdminAction(userId, action, details = {}) {
    this.logger.info('ExtensionLabs admin action', {
      userId,
      action,
      details,
      timestamp: new Date(),
      level: 'ADMIN_ACTION'
    });
  }

  // Performance metric logging
  logPerformanceMetric(operation, duration, details = {}) {
    const level = duration > 5000 ? 'warn' : 'info'; // Warn if > 5 seconds

    this.logger[level]('Performance metric', {
      operation,
      duration,
      details,
      timestamp: new Date(),
      level: 'PERFORMANCE'
    });

    // Update metrics
    this.metrics.requestCount++;
    this.metrics.responseTimes.push(duration);

    if (duration > 2000) { // Slow request threshold
      this.metrics.slowRequests++;
    }
  }

  // Security event logging
  logSecurityEvent(event, userId, details = {}) {
    this.logger.warn('Security event', {
      event,
      userId,
      details,
      timestamp: new Date(),
      level: 'SECURITY'
    });
  }

  // WebSocket event logging
  logWebSocketEvent(event, clientId, details = {}) {
    this.logger.info('WebSocket event', {
      event,
      clientId,
      details,
      timestamp: new Date(),
      level: 'WEBSOCKET'
    });
  }

  // Cache performance logging
  logCacheEvent(event, key, details = {}) {
    this.logger.debug('Cache event', {
      event,
      key,
      details,
      timestamp: new Date(),
      level: 'CACHE'
    });

    // Update cache metrics
    if (event === 'hit') {
      this.metrics.cacheHits++;
    } else if (event === 'miss') {
      this.metrics.cacheMisses++;
    }
  }

  // Database operation logging
  logDatabaseOperation(operation, collection, duration, details = {}) {
    const level = duration > 1000 ? 'warn' : 'debug'; // Warn if > 1 second

    this.logger[level]('Database operation', {
      operation,
      collection,
      duration,
      details,
      timestamp: new Date(),
      level: 'DATABASE'
    });
  }

  // Error logging with context
  logError(error, context = {}) {
    this.metrics.errorCount++;

    this.logger.error('ExtensionLabs admin error', {
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
        code: error.code
      },
      context: {
        userId: context.userId,
        path: context.path,
        method: context.method,
        ip: context.ip,
        userAgent: context.userAgent
      },
      timestamp: new Date()
    });
  }

  // API request logging
  logRequest(req, res, duration) {
    const logData = {
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      duration,
      ip: req.ip,
      userId: req.user?.id,
      userAgent: req.get('User-Agent'),
      timestamp: new Date()
    };

    if (res.statusCode >= 400) {
      this.logger.warn('API request warning', logData);
    } else {
      this.logger.info('API request', logData);
    }
  }

  // Compliance and audit logging
  logAuditTrail(action, userId, target, details = {}) {
    this.logger.info('Audit trail', {
      action,
      userId,
      target,
      details,
      timestamp: new Date(),
      level: 'AUDIT'
    });
  }

  // Business logic logging
  logBusinessEvent(event, details = {}) {
    this.logger.info('Business event', {
      event,
      details,
      timestamp: new Date(),
      level: 'BUSINESS'
    });
  }

  // System health logging
  logHealthCheck(healthData = {}) {
    this.logger.info('Health check', {
      ...healthData,
      timestamp: new Date(),
      level: 'HEALTH'
    });
  }

  // Metrics logging
  logMetrics() {
    const avgResponseTime = this.metrics.responseTimes.length > 0 ?
      this.metrics.responseTimes.reduce((a, b) => a + b, 0) / this.metrics.responseTimes.length : 0;

    const cacheHitRate = this.metrics.cacheHits + this.metrics.cacheMisses > 0 ?
      (this.metrics.cacheHits / (this.metrics.cacheHits + this.metrics.cacheMisses)) * 100 : 0;

    const metricsData = {
      requestCount: this.metrics.requestCount,
      errorCount: this.metrics.errorCount,
      errorRate: this.metrics.requestCount > 0 ?
        (this.metrics.errorCount / this.metrics.requestCount) * 100 : 0,
      avgResponseTime: Math.round(avgResponseTime),
      slowRequests: this.metrics.slowRequests,
      cacheHitRate: Math.round(cacheHitRate * 100) / 100,
      timestamp: new Date()
    };

    this.logger.info('Performance metrics', {
      ...metricsData,
      level: 'METRICS'
    });

    // Reset metrics for next interval
    this.metrics = {
      requestCount: 0,
      errorCount: 0,
      responseTimes: [],
      slowRequests: 0,
      cacheHits: 0,
      cacheMisses: 0
    };
  }

  // Request/response middleware for Express
  requestMiddleware() {
    return (req, res, next) => {
      const startTime = Date.now();

      // Log request
      this.logger.debug('Request started', {
        method: req.method,
        url: req.originalUrl,
        ip: req.ip,
        userId: req.user?.id
      });

      // Override res.end to log response
      const originalEnd = res.end;
      res.end = function(chunk, encoding) {
        const duration = Date.now() - startTime;

        // Log response
        this.logRequest(req, res, duration);

        // Call original end
        originalEnd.call(res, chunk, encoding);
      }.bind(this);

      next();
    };
  }

  // Error handling middleware
  errorMiddleware() {
    return (error, req, res, next) => {
      this.logError(error, {
        userId: req.user?.id,
        path: req.path,
        method: req.method,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });

      next(error);
    };
  }

  // Get log statistics
  getLogStats() {
    return {
      totalRequests: this.metrics.requestCount,
      totalErrors: this.metrics.errorCount,
      errorRate: this.metrics.requestCount > 0 ?
        (this.metrics.errorCount / this.metrics.requestCount) * 100 : 0,
      avgResponseTime: this.metrics.responseTimes.length > 0 ?
        this.metrics.responseTimes.reduce((a, b) => a + b, 0) / this.metrics.responseTimes.length : 0,
      slowRequests: this.metrics.slowRequests,
      cacheHitRate: this.metrics.cacheHits + this.metrics.cacheMisses > 0 ?
        (this.metrics.cacheHits / (this.metrics.cacheHits + this.metrics.cacheMisses)) * 100 : 0
    };
  }

  // Search logs
  async searchLogs(query, limit = 100) {
    // This is a simplified implementation. In production, you might want to use
    // a dedicated log management system like ELK stack or similar
    try {
      const fs = require('fs').promises;
      const logFiles = [
        'logs/ExtensionLabs-combined.log',
        'logs/ExtensionLabs-error.log',
        'logs/ExtensionLabs-admin-actions.log'
      ];

      const results = [];

      for (const file of logFiles) {
        try {
          const content = await fs.readFile(file, 'utf8');
          const lines = content.split('\n').filter(line => line.trim());

          for (const line of lines) {
            try {
              const logEntry = JSON.parse(line);
              if (this.matchesQuery(logEntry, query)) {
                results.push(logEntry);
                if (results.length >= limit) break;
              }
            } catch (parseError) {
              // Skip invalid JSON lines
              continue;
            }
          }

          if (results.length >= limit) break;
        } catch (fileError) {
          // Skip missing files
          continue;
        }
      }

      return results.slice(0, limit);
    } catch (error) {
      this.logger.error('Log search failed:', error);
      return [];
    }
  }

  matchesQuery(logEntry, query) {
    const searchString = JSON.stringify(logEntry).toLowerCase();
    const queryString = query.toLowerCase();

    return searchString.includes(queryString);
  }
}

// Export singleton instance
module.exports = new ExtensionLabsLogger();