const rateLimitingService = require('../services/RateLimitingService');
const { logger } = require('~/config');

/**
 * Rate Limiting Middleware
 * Provides configurable rate limiting for API endpoints
 */
const rateLimitMiddleware = (options = {}) => {
  const {
    type = 'api',
    keyGenerator = defaultKeyGenerator,
    skipSuccessfulRequests = false,
    skipFailedRequests = false,
    onLimitReached = defaultOnLimitReached
  } = options;

  return async (req, res, next) => {
    try {
      // Skip if request should be bypassed
      if (shouldSkipRequest(req)) {
        return next();
      }

      // Generate key for rate limiting
      const key = await keyGenerator(req);
      
      // Check rate limit
      const result = await rateLimitingService.checkRateLimit(key, type);
      
      if (!result.allowed) {
        // Add rate limit headers
        addRateLimitHeaders(res, result);
        
        // Call limit reached handler
        await onLimitReached(req, res, result);
        
        return;
      }

      // Add rate limit headers
      addRateLimitHeaders(res, result);

      // Track request completion for accurate counting
      trackRequestCompletion(req, res, key, type, {
        skipSuccessfulRequests,
        skipFailedRequests
      });

      next();
    } catch (error) {
      logger.error('[RateLimitMiddleware] Error:', error);
      next(error);
    }
  };
};

/**
 * Quota Middleware
 * Checks and enforces user quotas
 */
const quotaMiddleware = (options = {}) => {
  const {
    operation = 'request',
    skipCheck = defaultSkipCheck,
    onQuotaExceeded = defaultOnQuotaExceeded
  } = options;

  return async (req, res, next) => {
    try {
      // Skip if request should be bypassed
      if (await skipCheck(req)) {
        return next();
      }

      // Get user info
      const userId = req.user?.id;
      const userRole = req.user?.role || 'student';

      if (!userId) {
        return next();
      }

      // Check quota
      const result = await rateLimitingService.checkQuota(userId, userRole, operation);
      
      if (!result.allowed) {
        // Add quota headers
        addQuotaHeaders(res, {
          userId,
          role: userRole,
          ...result
        });
        
        // Call quota exceeded handler
        await onQuotaExceeded(req, res, result);
        
        return;
      }

      // Add quota headers
      addQuotaHeaders(res, {
        userId,
        role: userRole,
        ...result
      });

      // Track quota usage
      trackQuotaUsage(req, res, userId, userRole, operation);

      next();
    } catch (error) {
      logger.error('[QuotaMiddleware] Error:', error);
      next(error);
    }
  };
};

/**
 * Concurrent Request Limiter
 * Limits concurrent requests per user
 */
const concurrentRequestLimiter = (options = {}) => {
  const {
    maxConcurrent = 5,
    windowMs = 60000,
    keyGenerator = defaultKeyGenerator
  } = options;

  const activeRequests = new Map();

  return async (req, res, next) => {
    try {
      const key = await keyGenerator(req);
      
      // Get current concurrent count
      const current = activeRequests.get(key) || 0;
      
      if (current >= maxConcurrent) {
        res.status(429).json({
          success: false,
          error: {
            message: 'Too many concurrent requests',
            type: 'ConcurrentLimitError',
            code: 'CONCURRENT_LIMIT_EXCEEDED'
          },
          timestamp: new Date().toISOString()
        });
        return;
      }

      // Increment concurrent count
      activeRequests.set(key, current + 1);

      // Decrement when response finishes
      res.on('finish', () => {
        const count = activeRequests.get(key) || 0;
        if (count > 0) {
          activeRequests.set(key, count - 1);
        }
      });

      next();
    } catch (error) {
      logger.error('[ConcurrentRequestLimiter] Error:', error);
      next(error);
    }
  };
};

/**
 * File Size Limiter
 * Limits file upload sizes based on user role
 */
const fileSizeLimiter = (options = {}) => {
  const {
    maxSizeGenerator = defaultMaxSizeGenerator,
    onSizeExceeded = defaultOnSizeExceeded
  } = options;

  return async (req, res, next) => {
    try {
      if (!req.file && !req.files) {
        return next();
      }

      const userRole = req.user?.role || 'student';
      const maxSize = await maxSizeGenerator(userRole);

      const checkFileSize = (file) => {
        if (file.size > maxSize) {
          const error = new Error('File size exceeds limit');
          error.statusCode = 413;
          error.code = 'FILE_SIZE_EXCEEDED';
          throw error;
        }
      };

      // Check single file
      if (req.file) {
        checkFileSize(req.file);
      }

      // Check multiple files
      if (req.files) {
        const files = Array.isArray(req.files) ? req.files : Object.values(req.files).flat();
        files.forEach(checkFileSize);
      }

      next();
    } catch (error) {
      if (error.code === 'FILE_SIZE_EXCEEDED') {
        await onSizeExceeded(req, res, error, maxSize);
      } else {
        next(error);
      }
    }
  };
};

/**
 * Default key generator
 */
function defaultKeyGenerator(req) {
  const userId = req.user?.id;
  const ipAddress = req.ip;
  const endpoint = req.path;
  
  return `${userId || ipAddress}:${endpoint}`;
}

/**
 * Check if request should be skipped
 */
function shouldSkipRequest(req) {
  // Skip for certain user roles
  if (req.user?.role === 'SUPER_ADMIN') {
    return true;
  }

  // Skip for certain endpoints
  const skipEndpoints = ['/health', '/metrics', '/api/university/monitoring/health'];
  if (skipEndpoints.includes(req.path)) {
    return true;
  }

  return false;
}

/**
 * Add rate limit headers to response
 */
function addRateLimitHeaders(res, result) {
  res.set({
    'X-RateLimit-Limit': result.limit,
    'X-RateLimit-Remaining': result.remaining,
    'X-RateLimit-Reset': result.resetTime ? result.resetTime.getTime() : Date.now()
  });
}

/**
 * Add quota headers to response
 */
function addQuotaHeaders(res, quotaInfo) {
  if (quotaInfo.percentages) {
    res.set({
      'X-Quota-Requests-Used': quotaInfo.usage.requests,
      'X-Quota-Requests-Limit': quotaInfo.limits.dailyRequests,
      'X-Quota-Requests-Remaining': quotaInfo.remaining.requests,
      'X-Quota-Requests-Percentage': quotaInfo.percentages.requests,
      'X-Quota-Tokens-Used': quotaInfo.usage.tokens,
      'X-Quota-Tokens-Limit': quotaInfo.limits.dailyTokens,
      'X-Quota-Tokens-Remaining': quotaInfo.remaining.tokens,
      'X-Quota-Tokens-Percentage': quotaInfo.percentages.tokens
    });
  }
}

/**
 * Track request completion for accurate counting
 */
function trackRequestCompletion(req, res, key, type, options) {
  const originalSend = res.send;
  
  res.send = function(data) {
    const statusCode = res.statusCode;
    const isSuccess = statusCode >= 200 && statusCode < 400;
    const isFailure = statusCode >= 400;

    // Skip counting based on configuration
    if ((options.skipSuccessfulRequests && isSuccess) || 
        (options.skipFailedRequests && isFailure)) {
      return originalSend.call(this, data);
    }

    // Record successful request
    if (isSuccess) {
      rateLimitingService.recordQuotaUsage(
        req.user?.id || key,
        req.user?.role || 'student',
        { requests: 1 }
      );
    }

    return originalSend.call(this, data);
  };
}

/**
 * Track quota usage
 */
function trackQuotaUsage(req, res, userId, userRole, operation) {
  const originalSend = res.send;
  
  res.send = function(data) {
    const statusCode = res.statusCode;
    const isSuccess = statusCode >= 200 && statusCode < 400;

    if (isSuccess) {
      let usageData = {};

      switch (operation) {
        case 'request':
          usageData = { requests: 1 };
          break;
        case 'token':
          // This would be populated by the actual token usage
          usageData = { tokens: 0 };
          break;
        case 'concurrent':
          usageData = { concurrent: 1 };
          break;
      }

      if (Object.keys(usageData).length > 0) {
        rateLimitingService.recordQuotaUsage(userId, userRole, usageData);
      }
    }

    return originalSend.call(this, data);
  };
}

/**
 * Default limit reached handler
 */
async function defaultOnLimitReached(req, res, result) {
  res.status(429).json({
    success: false,
    error: {
      message: result.message || 'Rate limit exceeded',
      type: 'RateLimitError',
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfter: result.timeToReset
    },
    timestamp: new Date().toISOString()
  });
}

/**
 * Default quota exceeded handler
 */
async function defaultOnQuotaExceeded(req, res, result) {
  res.status(429).json({
    success: false,
    error: {
      message: result.message || 'Quota exceeded',
      type: 'QuotaError',
      code: 'QUOTA_EXCEEDED',
      limitType: result.limitType,
      currentUsage: result.currentUsage,
      maxLimit: result.maxLimit
    },
    timestamp: new Date().toISOString()
  });
}

/**
 * Default skip check for quota middleware
 */
async function defaultSkipCheck(req) {
  // Skip for admin users
  if (req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'UNIVERSITY_ADMIN') {
    return true;
  }

  // Skip for certain endpoints
  const skipEndpoints = ['/health', '/metrics', '/api/university/monitoring'];
  if (skipEndpoints.includes(req.path)) {
    return true;
  }

  return false;
}

/**
 * Default max size generator for file uploads
 */
async function defaultMaxSizeGenerator(userRole) {
  const quota = rateLimitingService.quotas.get(userRole);
  return quota?.maxFileSize || 10485760; // Default 10MB
}

/**
 * Default size exceeded handler
 */
async function defaultOnSizeExceeded(req, res, error, maxSize) {
  res.status(413).json({
    success: false,
    error: {
      message: 'File size exceeds limit',
      type: 'FileSizeError',
      code: 'FILE_SIZE_EXCEEDED',
      maxSize,
      actualSize: req.file?.size || req.files?.[0]?.size
    },
    timestamp: new Date().toISOString()
  });
}

/**
 * Predefined rate limiters for common use cases
 */
const rateLimiters = {
  // General API rate limiting
  api: rateLimitMiddleware({ type: 'api' }),
  
  // Authentication rate limiting
  auth: rateLimitMiddleware({ 
    type: 'auth',
    keyGenerator: (req) => req.ip // Use IP for auth attempts
  }),
  
  // Search rate limiting
  search: rateLimitMiddleware({ type: 'search' }),
  
  // File operation rate limiting
  file: rateLimitMiddleware({ type: 'file' }),
  
  // Chat rate limiting
  chat: rateLimitMiddleware({ type: 'chat' }),
  
  // Quota limiting
  quota: quotaMiddleware({ operation: 'request' }),
  
  // Token quota limiting
  tokenQuota: quotaMiddleware({ operation: 'token' }),
  
  // Concurrent request limiting
  concurrent: concurrentRequestLimiter(),
  
  // File size limiting
  fileSize: fileSizeLimiter()
};

module.exports = {
  rateLimitMiddleware,
  quotaMiddleware,
  concurrentRequestLimiter,
  fileSizeLimiter,
  rateLimiters
};