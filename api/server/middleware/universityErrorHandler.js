const { logger } = require('@librechat/data-schemas');

/**
 * Enterprise-level error handler for university routes
 * Provides comprehensive fallbacks and error reporting
 */
const universityErrorHandler = (err, req, res, next) => {
  // Log the error with context
  logger.error('University route error:', {
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    user: req.user?.email,
    role: req.user?.role,
    timestamp: new Date().toISOString()
  });

  // Database connection errors
  if (err.name === 'MongoNetworkError' || err.message?.includes('connection')) {
    return res.status(503).json({
      success: false,
      error: 'database_unavailable',
      message: 'Database temporarily unavailable',
      fallback: {
        message: 'System is operating in fallback mode',
        features: ['basic_auth', 'cached_data']
      },
      retryAfter: 30,
      timestamp: new Date().toISOString()
    });
  }

  // Authentication/Authorization errors
  if (err.name === 'UnauthorizedError' || err.status === 401) {
    return res.status(401).json({
      success: false,
      error: 'authentication_required',
      message: 'Valid authentication required',
      fallback: {
        loginUrl: '/auth/login',
        supportContact: 'admin@university.edu'
      },
      timestamp: new Date().toISOString()
    });
  }

  // Permission errors
  if (err.status === 403) {
    return res.status(403).json({
      success: false,
      error: 'insufficient_permissions',
      message: 'Admin role or higher required',
      fallback: {
        requestAccess: '/university/permissions/request',
        currentRole: req.user?.role || 'unknown'
      },
      timestamp: new Date().toISOString()
    });
  }

  // Validation errors
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      error: 'validation_failed',
      message: 'Invalid data provided',
      details: err.errors || err.message,
      fallback: {
        message: 'Check your input data and try again'
      },
      timestamp: new Date().toISOString()
    });
  }

  // Rate limiting errors
  if (err.status === 429) {
    return res.status(429).json({
      success: false,
      error: 'rate_limit_exceeded',
      message: 'Too many requests',
      fallback: {
        retryAfter: err.retryAfter || 60,
        message: 'Please wait before trying again'
      },
      timestamp: new Date().toISOString()
    });
  }

  // Default fallback for all other errors
  const statusCode = err.status || err.statusCode || 500;
  const isProduction = process.env.NODE_ENV === 'production';

  res.status(statusCode).json({
    success: false,
    error: 'system_error',
    message: isProduction ? 'An internal error occurred' : err.message,
    fallback: {
      message: 'Enterprise support is available',
      support: {
        email: 'support@university.edu',
        phone: '+1-800-SUPPORT',
        docs: '/docs/troubleshooting'
      },
      systemStatus: {
        operational: false,
        maintenance: false,
        incident: true
      }
    },
    errorId: generateErrorId(),
    debug: isProduction ? undefined : {
      stack: err.stack,
      details: err
    },
    timestamp: new Date().toISOString()
  });
};

/**
 * Generate unique error ID for tracking
 */
function generateErrorId() {
  return `ERR-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Enterprise circuit breaker middleware
 * Prevents cascade failures by failing fast when services are down
 */
const circuitBreaker = (options = {}) => {
  const { threshold = 5, timeout = 60000, resetTimeout = 300000 } = options;
  let failures = 0;
  let lastFailureTime = null;
  let state = 'CLOSED'; // CLOSED, OPEN, HALF_OPEN

  return (req, res, next) => {
    const now = Date.now();

    // Reset after timeout
    if (state === 'OPEN' && now - lastFailureTime > resetTimeout) {
      state = 'HALF_OPEN';
      failures = 0;
    }

    // Circuit is open - fail fast
    if (state === 'OPEN') {
      return res.status(503).json({
        success: false,
        error: 'service_unavailable',
        message: 'Service temporarily unavailable',
        fallback: {
          message: 'System is recovering, please try again later',
          retryAfter: Math.ceil((resetTimeout - (now - lastFailureTime)) / 1000)
        },
        circuitBreaker: {
          state: 'OPEN',
          failures,
          resetTime: new Date(lastFailureTime + resetTimeout).toISOString()
        },
        timestamp: new Date().toISOString()
      });
    }

    // Monitor for failures
    const originalSend = res.json;
    res.json = function(data) {
      if (!data.success && res.statusCode >= 500) {
        failures++;
        lastFailureTime = now;
        
        if (failures >= threshold) {
          state = 'OPEN';
          logger.warn(`Circuit breaker OPENED for university routes after ${failures} failures`);
        }
      } else if (data.success && state === 'HALF_OPEN') {
        // Success in half-open state - close circuit
        state = 'CLOSED';
        failures = 0;
        logger.info('Circuit breaker CLOSED - service recovered');
      }

      return originalSend.call(this, data);
    };

    next();
  };
};

module.exports = {
  universityErrorHandler,
  circuitBreaker
};