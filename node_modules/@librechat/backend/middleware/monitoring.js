const ExtensionLabsLogger = require('../services/UniversityLogger');

class MonitoringMiddleware {
  // Request monitoring middleware
  static requestMonitor() {
    return (req, res, next) => {
      const startTime = Date.now();
      const requestId = require('crypto').randomUUID();

      // Add request ID and start time to request
      req.requestId = requestId;
      req.startTime = startTime;

      // Log request start
      ExtensionLabsLogger.logger.debug('Request started', {
        requestId,
        method: req.method,
        url: req.originalUrl,
        ip: req.ip,
        userId: req.user?.id,
        userAgent: req.get('User-Agent')
      });

      // Track response
      const originalJson = res.json;
      res.json = function(data) {
        const duration = Date.now() - startTime;

        // Log successful response
        ExtensionLabsLogger.logRequest(req, res, duration);

        // DISABLED: Performance metrics already captured in request log above
        // Log performance metrics
        // ExtensionLabsLogger.logPerformanceMetric(
        //   `${req.method} ${req.route?.path || req.originalUrl}`,
        //   duration,
        //   {
        //     requestId,
        //     statusCode: res.statusCode,
        //     userId: req.user?.id,
        //     responseSize: JSON.stringify(data).length
        //   }
        // );

        // Call original json method
        return originalJson.call(this, data);
      };

      next();
    };
  }

  // Error monitoring middleware
  static errorMonitor() {
    return (error, req, res, next) => {
      const duration = req.startTime ? Date.now() - req.startTime : 0;

      ExtensionLabsLogger.logError(error, {
        requestId: req.requestId,
        userId: req.user?.id,
        path: req.path,
        method: req.method,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        duration,
        statusCode: res.statusCode
      });

      // Log performance impact
      ExtensionLabsLogger.logPerformanceMetric(
        `ERROR: ${req.method} ${req.originalUrl}`,
        duration,
        {
          requestId: req.requestId,
          error: error.message,
          errorType: error.name
        }
      );

      next(error);
    };
  }

  // Database operation monitoring
  static databaseMonitor() {
    return (operation, collection) => {
      return async (target, propertyKey, descriptor) => {
        const originalMethod = descriptor.value;

        descriptor.value = async function(...args) {
          const startTime = Date.now();
          const operationId = require('crypto').randomUUID();

          try {
            ExtensionLabsLogger.logger.debug('Database operation started', {
              operationId,
              operation,
              collection,
              args: args.map(arg => typeof arg === 'object' ? '[Object]' : arg)
            });

            const result = await originalMethod.apply(this, args);

            const duration = Date.now() - startTime;
            ExtensionLabsLogger.logDatabaseOperation(operation, collection, duration, {
              operationId,
              success: true,
              resultSize: Array.isArray(result) ? result.length : 1
            });

            return result;
          } catch (error) {
            const duration = Date.now() - startTime;
            ExtensionLabsLogger.logDatabaseOperation(operation, collection, duration, {
              operationId,
              success: false,
              error: error.message
            });

            throw error;
          }
        };

        return descriptor;
      };
    };
  }

  // Cache monitoring middleware
  static cacheMonitor() {
    return {
      get: function(target, propertyKey, descriptor) {
        const originalMethod = descriptor.value;

        descriptor.value = async function(...args) {
          const cacheKey = args[0];
          const startTime = Date.now();

          try {
            const result = await originalMethod.apply(this, args);
            const duration = Date.now() - startTime;

            if (result !== null && result !== undefined) {
              ExtensionLabsLogger.logCacheEvent('hit', cacheKey, {
                duration,
                size: JSON.stringify(result).length
              });
            } else {
              ExtensionLabsLogger.logCacheEvent('miss', cacheKey, { duration });
            }

            return result;
          } catch (error) {
            ExtensionLabsLogger.logCacheEvent('error', cacheKey, {
              error: error.message,
              duration: Date.now() - startTime
            });

            throw error;
          }
        };

        return descriptor;
      },

      set: function(target, propertyKey, descriptor) {
        const originalMethod = descriptor.value;

        descriptor.value = async function(...args) {
          const [key, value] = args;
          const startTime = Date.now();

          try {
            const result = await originalMethod.apply(this, args);
            const duration = Date.now() - startTime;

            ExtensionLabsLogger.logCacheEvent('set', key, {
              duration,
              size: JSON.stringify(value).length
            });

            return result;
          } catch (error) {
            ExtensionLabsLogger.logCacheEvent('set_error', key, {
              error: error.message,
              duration: Date.now() - startTime
            });

            throw error;
          }
        };

        return descriptor;
      }
    };
  }

  // WebSocket monitoring
  static webSocketMonitor() {
    return (ws, req, next) => {
      const connectionId = req.ws?.clientId || require('crypto').randomUUID();
      const startTime = Date.now();

      ExtensionLabsLogger.logWebSocketEvent('connection', connectionId, {
        ip: req.ip,
        userId: req.user?.id,
        userAgent: req.get('User-Agent')
      });

      // Track message count
      let messageCount = 0;
      let errorCount = 0;

      const originalSend = ws.send;
      ws.send = function(data) {
        messageCount++;
        ExtensionLabsLogger.logWebSocketEvent('message_sent', connectionId, {
          messageCount,
          size: data.length
        });

        return originalSend.call(this, data);
      };

      ws.on('message', (message) => {
        messageCount++;
        ExtensionLabsLogger.logWebSocketEvent('message_received', connectionId, {
          messageCount,
          size: message.length
        });
      });

      ws.on('error', (error) => {
        errorCount++;
        ExtensionLabsLogger.logWebSocketEvent('error', connectionId, {
          error: error.message,
          errorCount
        });
      });

      ws.on('close', (code, reason) => {
        const duration = Date.now() - startTime;
        ExtensionLabsLogger.logWebSocketEvent('disconnection', connectionId, {
          code,
          reason,
          duration,
          messageCount,
          errorCount
        });
      });

      next();
    };
  }

  // Security event monitoring
  static securityMonitor() {
    return (req, res, next) => {
      const originalIp = req.ip;

      // Track suspicious patterns
      const suspiciousPatterns = [
        /union.*select/i,
        /drop.*table/i,
        /javascript:/i,
        /<script/i,
        /\$where/i
      ];

      const checkSuspiciousInput = (input) => {
        if (typeof input === 'string') {
          for (const pattern of suspiciousPatterns) {
            if (pattern.test(input)) {
              ExtensionLabsLogger.logSecurityEvent('suspicious_input_detected', req.user?.id, {
                pattern: pattern.toString(),
                input: input.substring(0, 100),
                path: req.path,
                ip: originalIp
              });
              return true;
            }
          }
        } else if (typeof input === 'object' && input !== null) {
          return Object.values(input).some(checkSuspiciousInput);
        }
        return false;
      };

      // Check request body, query, and params
      checkSuspiciousInput(req.body);
      checkSuspiciousInput(req.query);
      checkSuspiciousInput(req.params);

      // Track rate limiting
      const rateLimitKey = `rate_limit:${originalIp}:${req.path}`;
      // This would need to be integrated with your rate limiting implementation

      next();
    };
  }

  // Business metrics monitoring
  static businessMetrics() {
    return (req, res, next) => {
      const originalJson = res.json;
      res.json = function(data) {
        // Track business metrics based on the response
        if (data.success) {
          ExtensionLabsLogger.logBusinessEvent('successful_operation', {
            operation: `${req.method} ${req.route?.path || req.originalUrl}`,
            userId: req.user?.id,
            responseTime: req.startTime ? Date.now() - req.startTime : 0
          });
        }

        return originalJson.call(this, data);
      };

      next();
    };
  }

  // Health check endpoint
  static healthCheck() {
    return async (req, res) => {
      const healthData = {
        status: 'healthy',
        timestamp: new Date(),
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        version: process.version,
        environment: process.env.NODE_ENV
      };

      // Add custom health checks
      try {
        // Check database connectivity
        const mongoose = require('mongoose');
        if (mongoose.connection.readyState === 1) {
          healthData.database = 'connected';
        } else {
          healthData.database = 'disconnected';
          healthData.status = 'degraded';
        }

        // Check cache connectivity
        const CacheManager = require('../services/CacheManager');
        if (CacheManager.redisAvailable) {
          healthData.cache = 'connected';
        } else {
          healthData.cache = 'memory_only';
        }

        // Add performance metrics
        healthData.metrics = ExtensionLabsLogger.getLogStats();

      } catch (error) {
        healthData.status = 'unhealthy';
        healthData.error = error.message;
      }

      ExtensionLabsLogger.logHealthCheck(healthData);

      res.status(healthData.status === 'healthy' ? 200 : 503).json(healthData);
    };
  }

  // Metrics endpoint
  static metrics() {
    return (req, res) => {
      const metrics = {
        ...ExtensionLabsLogger.getLogStats(),
        timestamp: new Date(),
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        cpu: process.cpuUsage()
      };

      res.json(metrics);
    };
  }
}

module.exports = MonitoringMiddleware;