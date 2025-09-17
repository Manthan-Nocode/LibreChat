const { getPerformanceMonitoringService } = require('../services/PerformanceMonitoringService');

/**
 * Performance Monitoring Middleware
 * Provides comprehensive performance monitoring for Express applications
 */

/**
 * HTTP request performance monitoring middleware
 */
function performanceMonitor(req, res, next) {
  const startTime = Date.now();
  const performanceService = getPerformanceMonitoringService();
  
  // Track response
  const originalSend = res.send;
  res.send = function(data) {
    const responseTime = Date.now() - startTime;
    
    // Record HTTP metric
    performanceService.recordHttpRequest(req, res, responseTime);
    
    // Add performance headers
    res.set('X-Response-Time', responseTime + 'ms');
    res.set('X-Performance-ID', generatePerformanceId());
    
    return originalSend.call(this, data);
  };
  
  // Track errors
  const originalJson = res.json;
  res.json = function(data) {
    const responseTime = Date.now() - startTime;
    
    // Record HTTP metric
    performanceService.recordHttpRequest(req, res, responseTime);
    
    // Add performance headers
    res.set('X-Response-Time', responseTime + 'ms');
    res.set('X-Performance-ID', generatePerformanceId());
    
    return originalJson.call(this, data);
  };
  
  next();
}

/**
 * Database operation monitoring middleware
 */
function databaseMonitor(operation, collection) {
  return function(target, propertyKey, descriptor) {
    const originalMethod = descriptor.value;
    
    descriptor.value = async function(...args) {
      const startTime = Date.now();
      const performanceService = getPerformanceMonitoringService();
      
      try {
        const result = await originalMethod.apply(this, args);
        const executionTime = Date.now() - startTime;
        
        // Record successful database operation
        performanceService.recordDatabaseQuery(operation, collection, executionTime);
        
        return result;
      } catch (error) {
        const executionTime = Date.now() - startTime;
        
        // Record failed database operation
        performanceService.recordDatabaseQuery(operation, collection, executionTime, error);
        
        throw error;
      }
    };
    
    return descriptor;
  };
}

/**
 * External service call monitoring middleware
 */
function externalServiceMonitor(service, endpoint) {
  return function(target, propertyKey, descriptor) {
    const originalMethod = descriptor.value;
    
    descriptor.value = async function(...args) {
      const startTime = Date.now();
      const performanceService = getPerformanceMonitoringService();
      
      try {
        const result = await originalMethod.apply(this, args);
        const responseTime = Date.now() - startTime;
        
        // Record successful external call
        performanceService.recordExternalCall(service, endpoint, responseTime);
        
        return result;
      } catch (error) {
        const responseTime = Date.now() - startTime;
        
        // Record failed external call
        performanceService.recordExternalCall(service, endpoint, responseTime, error);
        
        throw error;
      }
    };
    
    return descriptor;
  };
}

/**
 * Custom metric recording middleware
 */
function recordCustomMetric(name, value, metadata = {}) {
  return function(req, res, next) {
    const performanceService = getPerformanceMonitoringService();
    
    // Record custom metric
    performanceService.recordCustomMetric(name, value, {
      ...metadata,
      url: req.url,
      method: req.method,
      userId: req.user?._id
    });
    
    next();
  };
}

/**
 * Response time monitoring middleware
 */
function responseTimeMonitor(threshold = 1000) {
  return function(req, res, next) {
    const startTime = Date.now();
    const performanceService = getPerformanceMonitoringService();
    
    // Track response
    res.on('finish', () => {
      const responseTime = Date.now() - startTime;
      
      // Record slow requests
      if (responseTime > threshold) {
        performanceService.recordCustomMetric('slow_request', responseTime, {
          url: req.url,
          method: req.method,
          threshold,
          statusCode: res.statusCode
        });
      }
    });
    
    next();
  };
}

/**
 * Memory usage monitoring middleware
 */
function memoryMonitor(threshold = 0.8) {
  return function(req, res, next) {
    const performanceService = getPerformanceMonitoringService();
    const memUsage = process.memoryUsage();
    const memoryUsageRatio = memUsage.heapUsed / memUsage.heapTotal;
    
    // Record memory usage
    performanceService.recordCustomMetric('memory_usage', memoryUsageRatio, {
      heapUsed: memUsage.heapUsed,
      heapTotal: memUsage.heapTotal,
      external: memUsage.external,
      rss: memUsage.rss
    });
    
    // Alert on high memory usage
    if (memoryUsageRatio > threshold) {
      performanceService.recordCustomMetric('high_memory_usage', memoryUsageRatio, {
        threshold,
        url: req.url,
        method: req.method
      });
    }
    
    next();
  };
}

/**
 * CPU usage monitoring middleware
 */
function cpuMonitor(threshold = 0.7) {
  return function(req, res, next) {
    const performanceService = getPerformanceMonitoringService();
    const cpuUsage = process.cpuUsage();
    
    // Record CPU usage
    performanceService.recordCustomMetric('cpu_usage', cpuUsage.user + cpuUsage.system, {
      user: cpuUsage.user,
      system: cpuUsage.system
    });
    
    next();
  };
}

/**
 * Request size monitoring middleware
 */
function requestSizeMonitor(maxSize = 10 * 1024 * 1024) {
  return function(req, res, next) {
    const performanceService = getPerformanceMonitoringService();
    
    // Monitor request size
    if (req.headers['content-length']) {
      const contentLength = parseInt(req.headers['content-length']);
      
      performanceService.recordCustomMetric('request_size', contentLength, {
        url: req.url,
        method: req.method
      });
      
      // Alert on large requests
      if (contentLength > maxSize) {
        performanceService.recordCustomMetric('large_request', contentLength, {
          maxSize,
          url: req.url,
          method: req.method
        });
      }
    }
    
    next();
  };
}

/**
 * Response size monitoring middleware
 */
function responseSizeMonitor(maxSize = 10 * 1024 * 1024) {
  return function(req, res, next) {
    const performanceService = getPerformanceMonitoringService();
    const originalSend = res.send;
    const originalJson = res.json;
    
    res.send = function(data) {
      const responseSize = Buffer.byteLength(data, 'utf8');
      
      performanceService.recordCustomMetric('response_size', responseSize, {
        url: req.url,
        method: req.method,
        statusCode: res.statusCode
      });
      
      // Alert on large responses
      if (responseSize > maxSize) {
        performanceService.recordCustomMetric('large_response', responseSize, {
          maxSize,
          url: req.url,
          method: req.method,
          statusCode: res.statusCode
        });
      }
      
      return originalSend.call(this, data);
    };
    
    res.json = function(data) {
      const responseSize = Buffer.byteLength(JSON.stringify(data), 'utf8');
      
      performanceService.recordCustomMetric('response_size', responseSize, {
        url: req.url,
        method: req.method,
        statusCode: res.statusCode
      });
      
      // Alert on large responses
      if (responseSize > maxSize) {
        performanceService.recordCustomMetric('large_response', responseSize, {
          maxSize,
          url: req.url,
          method: req.method,
          statusCode: res.statusCode
        });
      }
      
      return originalJson.call(this, data);
    };
    
    next();
  };
}

/**
 * Connection monitoring middleware
 */
function connectionMonitor() {
  return function(req, res, next) {
    const performanceService = getPerformanceMonitoringService();
    
    // Record connection
    performanceService.recordCustomMetric('connection', 1, {
      url: req.url,
      method: req.method,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    
    // Track connection duration
    const startTime = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - startTime;
      
      performanceService.recordCustomMetric('connection_duration', duration, {
        url: req.url,
        method: req.method,
        statusCode: res.statusCode
      });
    });
    
    next();
  };
}

/**
 * Error rate monitoring middleware
 */
function errorRateMonitor() {
  return function(req, res, next) {
    const performanceService = getPerformanceMonitoringService();
    
    // Track errors
    const originalSend = res.send;
    const originalJson = res.json;
    
    const sendResponse = function(data, sendFunction) {
      if (res.statusCode >= 400) {
        performanceService.recordCustomMetric('error', 1, {
          url: req.url,
          method: req.method,
          statusCode: res.statusCode,
          errorType: res.statusCode >= 500 ? 'server_error' : 'client_error'
        });
      }
      
      return sendFunction.call(this, data);
    };
    
    res.send = function(data) {
      return sendResponse.call(this, data, originalSend);
    };
    
    res.json = function(data) {
      return sendResponse.call(this, data, originalJson);
    };
    
    next();
  };
}

/**
 * Throughput monitoring middleware
 */
function throughputMonitor() {
  const requestCounts = new Map();
  const windowSize = 60000; // 1 minute
  
  return function(req, res, next) {
    const performanceService = getPerformanceMonitoringService();
    const now = Date.now();
    const windowStart = now - windowSize;
    
    // Clean old entries
    for (const [timestamp, count] of requestCounts) {
      if (timestamp < windowStart) {
        requestCounts.delete(timestamp);
      }
    }
    
    // Count current request
    const currentWindow = Math.floor(now / 1000) * 1000;
    requestCounts.set(currentWindow, (requestCounts.get(currentWindow) || 0) + 1);
    
    // Calculate throughput
    const totalRequests = Array.from(requestCounts.values()).reduce((sum, count) => sum + count, 0);
    const throughput = totalRequests / (windowSize / 1000); // requests per second
    
    // Record throughput
    performanceService.recordCustomMetric('throughput', throughput, {
      windowSize,
      totalRequests
    });
    
    next();
  };
}

/**
 * Cache hit/miss monitoring middleware
 */
function cacheMonitor() {
  return function(req, res, next) {
    const performanceService = getPerformanceMonitoringService();
    
    // Monitor cache operations
    const originalSend = res.send;
    const originalJson = res.json;
    
    res.send = function(data) {
      if (res.get('X-Cache') === 'HIT') {
        performanceService.recordCustomMetric('cache_hit', 1, {
          url: req.url,
          method: req.method
        });
      } else if (res.get('X-Cache') === 'MISS') {
        performanceService.recordCustomMetric('cache_miss', 1, {
          url: req.url,
          method: req.method
        });
      }
      
      return originalSend.call(this, data);
    };
    
    res.json = function(data) {
      if (res.get('X-Cache') === 'HIT') {
        performanceService.recordCustomMetric('cache_hit', 1, {
          url: req.url,
          method: req.method
        });
      } else if (res.get('X-Cache') === 'MISS') {
        performanceService.recordCustomMetric('cache_miss', 1, {
          url: req.url,
          method: req.method
        });
      }
      
      return originalJson.call(this, data);
    };
    
    next();
  };
}

/**
 * Generate unique performance ID
 */
function generatePerformanceId() {
  return `perf_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Performance monitoring utilities
 */
const performanceUtils = {
  /**
   * Create performance timer
   */
  timer(label) {
    const start = Date.now();
    const performanceService = getPerformanceMonitoringService();
    
    return {
      stop() {
        const duration = Date.now() - start;
        performanceService.recordCustomMetric(`timer_${label}`, duration);
        return duration;
      },
      
      lap(lapLabel) {
        const duration = Date.now() - start;
        performanceService.recordCustomMetric(`timer_${label}_${lapLabel}`, duration);
        return duration;
      }
    };
  },
  
  /**
   * Increment counter metric
   */
  increment(name, value = 1, metadata = {}) {
    const performanceService = getPerformanceMonitoringService();
    performanceService.recordCustomMetric(name, value, metadata);
  },
  
  /**
   * Record gauge metric
   */
  gauge(name, value, metadata = {}) {
    const performanceService = getPerformanceMonitoringService();
    performanceService.recordCustomMetric(name, value, metadata);
  },
  
  /**
   * Record histogram metric
   */
  histogram(name, value, metadata = {}) {
    const performanceService = getPerformanceMonitoringService();
    performanceService.recordCustomMetric(name, value, metadata);
  }
};

module.exports = {
  performanceMonitor,
  databaseMonitor,
  externalServiceMonitor,
  recordCustomMetric,
  responseTimeMonitor,
  memoryMonitor,
  cpuMonitor,
  requestSizeMonitor,
  responseSizeMonitor,
  connectionMonitor,
  errorRateMonitor,
  throughputMonitor,
  cacheMonitor,
  performanceUtils
};