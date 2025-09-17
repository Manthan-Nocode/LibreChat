const APIUsageLog = require('../models/APIUsageLog');
const AuditService = require('../services/AuditService');

/**
 * API Monitoring Middleware
 * Tracks all API requests for monitoring and analytics
 */
const apiMonitor = (options = {}) => {
  const {
    excludePaths = ['/health', '/metrics'],
    excludeUserAgents = ['ping', 'monitor', 'health-check'],
    sampleRate = 1.0, // Log 100% of requests by default
    slowRequestThreshold = 5000 // 5 seconds
  } = options;

  return (req, res, next) => {
    // Skip monitoring for excluded paths
    if (excludePaths.some(path => req.path.includes(path))) {
      return next();
    }

    // Skip monitoring for certain user agents
    const userAgent = req.get('User-Agent') || '';
    if (excludeUserAgents.some(agent => userAgent.toLowerCase().includes(agent))) {
      return next();
    }

    // Sample requests if sampleRate < 1
    if (Math.random() > sampleRate) {
      return next();
    }

    const startTime = Date.now();
    const requestId = req.headers['x-request-id'] || `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    // Add request ID to response headers
    res.set('X-Request-ID', requestId);

    // Store original end method
    const originalEnd = res.end;
    
    // Track response size
    let responseSize = 0;
    
    // Override res.write to track response size
    const originalWrite = res.write;
    res.write = function(chunk, encoding) {
      if (chunk) {
        responseSize += Buffer.byteLength(chunk, encoding);
      }
      return originalWrite.call(this, chunk, encoding);
    };

    // Override res.end to capture metrics
    res.end = function(chunk, encoding) {
      if (chunk) {
        responseSize += Buffer.byteLength(chunk, encoding);
      }
      
      const responseTime = Date.now() - startTime;
      
      // Log API usage asynchronously
      logApiUsage(req, res, {
        requestId,
        responseTime,
        responseSize,
        startTime
      }).catch(error => {
        console.error('Failed to log API usage:', error);
      });
      
      // Check for slow requests
      if (responseTime > slowRequestThreshold) {
        console.warn(`[API Monitor] Slow request detected: ${req.method} ${req.path} took ${responseTime}ms`);
      }
      
      return originalEnd.call(this, chunk, encoding);
    };

    next();
  };
};

/**
 * Log API usage data
 */
async function logApiUsage(req, res, metrics) {
  try {
    const logData = {
      endpoint: req.path,
      method: req.method,
      userId: req.user?.id || null,
      userEmail: req.user?.email || 'anonymous',
      userRole: req.user?.role || 'anonymous',
      department: req.user?.department || null,
      statusCode: res.statusCode,
      responseTime: metrics.responseTime,
      requestSize: req.headers['content-length'] ? parseInt(req.headers['content-length']) : 0,
      responseSize: metrics.responseSize,
      ipAddress: getClientIP(req),
      userAgent: req.get('User-Agent'),
      timestamp: new Date(metrics.startTime),
      metadata: {
        requestId: metrics.requestId,
        query: req.query,
        params: req.params,
        protocol: req.protocol,
        host: req.get('host')
      }
    };

    // Add error information if present
    if (res.statusCode >= 400) {
      logData.error = res.statusMessage || 'Request failed';
      logData.metadata.errorStack = res.errorStack;
    }

    // Log to database
    await APIUsageLog.logRequest(logData);

    // Log critical errors to audit system
    if (res.statusCode >= 500) {
      await AuditService.logAction({
        userId: req.user?.id || 'anonymous',
        userEmail: req.user?.email || 'anonymous',
        userRole: req.user?.role || 'anonymous',
        action: 'API_ERROR',
        resourceType: 'API_ENDPOINT',
        description: `API error: ${req.method} ${req.path} returned ${res.statusCode}`,
        ipAddress: getClientIP(req),
        result: 'FAILURE',
        errorMessage: res.statusMessage,
        severity: 'HIGH',
        metadata: {
          endpoint: req.path,
          method: req.method,
          statusCode: res.statusCode,
          responseTime: metrics.responseTime,
          requestId: metrics.requestId
        }
      });
    }

    // Log slow requests to audit system
    if (metrics.responseTime > 10000) { // 10 seconds
      await AuditService.logAction({
        userId: req.user?.id || 'anonymous',
        userEmail: req.user?.email || 'anonymous',
        userRole: req.user?.role || 'anonymous',
        action: 'SLOW_API_REQUEST',
        resourceType: 'API_ENDPOINT',
        description: `Slow API request: ${req.method} ${req.path} took ${metrics.responseTime}ms`,
        ipAddress: getClientIP(req),
        result: 'SUCCESS',
        severity: 'MEDIUM',
        metadata: {
          endpoint: req.path,
          method: req.method,
          responseTime: metrics.responseTime,
          requestId: metrics.requestId
        }
      });
    }
  } catch (error) {
    console.error('API monitoring error:', error);
    // Don't throw to prevent blocking API responses
  }
}

/**
 * Get client IP address
 */
function getClientIP(req) {
  return req.headers['x-forwarded-for'] || 
         req.headers['x-real-ip'] || 
         req.connection.remoteAddress || 
         req.socket.remoteAddress || 
         req.connection.socket.remoteAddress;
}

/**
 * Get API metrics middleware
 */
const getApiMetrics = async (req, res, next) => {
  try {
    const timeRange = req.query.timeRange || '24h';
    const endpoint = req.query.endpoint;
    const method = req.query.method;

    let metrics;
    
    if (endpoint && method) {
      metrics = await APIUsageLog.getEndpointStats(endpoint, method, timeRange);
    } else {
      metrics = await APIUsageLog.getSystemMetrics(timeRange);
    }

    res.json({
      success: true,
      data: metrics,
      timeRange,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Failed to get API metrics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve metrics'
    });
  }
};

/**
 * Get top endpoints middleware
 */
const getTopEndpoints = async (req, res, next) => {
  try {
    const timeRange = req.query.timeRange || '24h';
    const limit = parseInt(req.query.limit) || 10;

    const topEndpoints = await APIUsageLog.getTopEndpoints(timeRange, limit);

    res.json({
      success: true,
      data: topEndpoints,
      timeRange,
      limit,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Failed to get top endpoints:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve top endpoints'
    });
  }
};

/**
 * Get error logs middleware
 */
const getErrorLogs = async (req, res, next) => {
  try {
    const timeRange = req.query.timeRange || '24h';
    const limit = parseInt(req.query.limit) || 50;

    const errors = await APIUsageLog.getErrorLogs(timeRange, limit);

    res.json({
      success: true,
      data: errors,
      timeRange,
      limit,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Failed to get error logs:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve error logs'
    });
  }
};

module.exports = {
  apiMonitor,
  getApiMetrics,
  getTopEndpoints,
  getErrorLogs
};