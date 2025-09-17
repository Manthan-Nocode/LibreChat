const errorHandlingService = require('../services/ErrorHandlingService');
const { logger } = require('~/config');

/**
 * Enhanced Error Handling Middleware
 * Provides structured error responses, logging, and recovery
 */
const enhancedErrorHandler = (options = {}) => {
  const {
    showStack = process.env.NODE_ENV === 'development',
    logErrors = true,
    enableRecovery = true
  } = options;

  return async (err, req, res, next) => {
    // Skip if headers already sent
    if (res.headersSent) {
      return next(err);
    }

    const errorContext = {
      location: 'middleware',
      endpoint: req.path,
      method: req.method,
      userId: req.user?.id,
      userEmail: req.user?.email,
      userRole: req.user?.role,
      department: req.user?.department,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
      query: req.query,
      params: req.params,
      body: req.method !== 'GET' ? req.body : undefined,
      timestamp: new Date().toISOString()
    };

    try {
      // Log the error
      if (logErrors) {
        await errorHandlingService.logError(err, errorContext);
      }

      // Attempt recovery if enabled
      if (enableRecovery) {
        const recoveryStrategy = errorHandlingService.createRecoveryStrategy(err, errorContext);
        if (recoveryStrategy.action !== 'log_and_continue') {
          try {
            const recoveryResult = await errorHandlingService.executeRecovery(recoveryStrategy);
            if (recoveryResult) {
              logger.info('[EnhancedErrorHandler] Recovery successful for:', err.message);
              return res.json({
                success: true,
                message: 'Operation recovered after error',
                data: recoveryResult
              });
            }
          } catch (recoveryError) {
            logger.warn('[EnhancedErrorHandler] Recovery failed:', recoveryError.message);
          }
        }
      }

      // Determine response status
      let statusCode = err.statusCode || err.status || 500;
      
      // Handle specific error types
      if (err.name === 'ValidationError') {
        statusCode = 400;
      } else if (err.name === 'CastError') {
        statusCode = 400;
      } else if (err.code === 11000) {
        statusCode = 409; // Conflict
      } else if (err.name === 'JsonWebTokenError') {
        statusCode = 401;
      } else if (err.name === 'TokenExpiredError') {
        statusCode = 401;
      }

      // Create error response
      const errorResponse = {
        success: false,
        error: {
          message: err.message || 'Internal Server Error',
          type: err.name || 'Error',
          code: err.code || 'INTERNAL_ERROR'
        },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id']
      };

      // Add stack trace in development
      if (showStack && err.stack) {
        errorResponse.error.stack = err.stack;
      }

      // Add validation errors if present
      if (err.errors) {
        errorResponse.error.details = Object.values(err.errors).map(e => ({
          field: e.path,
          message: e.message
        }));
      }

      // Log response for debugging
      logger.debug('[EnhancedErrorHandler] Sending error response:', {
        statusCode,
        error: errorResponse.error,
        context: errorContext
      });

      res.status(statusCode).json(errorResponse);

    } catch (handlerError) {
      // If the error handler itself fails, log and send basic response
      logger.error('[EnhancedErrorHandler] Handler failed:', handlerError);
      res.status(500).json({
        success: false,
        error: {
          message: 'Internal Server Error',
          type: 'ErrorHandlerError'
        },
        timestamp: new Date().toISOString()
      });
    }
  };
};

/**
 * Async Error Wrapper
 * Wraps async route handlers to automatically catch errors
 */
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Route Error Handler
 * Specific error handling for routes with custom logic
 */
const routeErrorHandler = (routeName, options = {}) => {
  return async (err, req, res, next) => {
    const routeContext = {
      location: `route:${routeName}`,
      routeName,
      endpoint: req.path,
      method: req.method,
      userId: req.user?.id,
      userEmail: req.user?.email,
      userRole: req.user?.role,
      department: req.user?.department,
      timestamp: new Date().toISOString()
    };

    // Route-specific error handling
    switch (routeName) {
      case 'auth':
        return handleAuthError(err, req, res, routeContext);
      case 'database':
        return handleDatabaseError(err, req, res, routeContext);
      case 'api':
        return handleApiError(err, req, res, routeContext);
      case 'file':
        return handleFileError(err, req, res, routeContext);
      default:
        return next(err);
    }
  };
};

/**
 * Handle authentication errors
 */
const handleAuthError = async (err, req, res, context) => {
  await errorHandlingService.logError(err, context);
  
  const statusCode = err.statusCode || 401;
  res.status(statusCode).json({
    success: false,
    error: {
      message: 'Authentication failed',
      type: 'AuthenticationError',
      code: err.code || 'AUTH_FAILED'
    },
    timestamp: new Date().toISOString()
  });
};

/**
 * Handle database errors
 */
const handleDatabaseError = async (err, req, res, context) => {
  await errorHandlingService.logError(err, context);
  
  let statusCode = 500;
  let errorMessage = 'Database operation failed';
  
  if (err.name === 'ValidationError') {
    statusCode = 400;
    errorMessage = 'Invalid data provided';
  } else if (err.code === 11000) {
    statusCode = 409;
    errorMessage = 'Resource already exists';
  }
  
  res.status(statusCode).json({
    success: false,
    error: {
      message: errorMessage,
      type: 'DatabaseError',
      code: err.code || 'DB_ERROR'
    },
    timestamp: new Date().toISOString()
  });
};

/**
 * Handle API errors
 */
const handleApiError = async (err, req, res, context) => {
  await errorHandlingService.logError(err, context);
  
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    error: {
      message: err.message || 'API request failed',
      type: 'ApiError',
      code: err.code || 'API_ERROR'
    },
    timestamp: new Date().toISOString()
  });
};

/**
 * Handle file operation errors
 */
const handleFileError = async (err, req, res, context) => {
  await errorHandlingService.logError(err, context);
  
  let statusCode = 500;
  let errorMessage = 'File operation failed';
  
  if (err.code === 'ENOENT') {
    statusCode = 404;
    errorMessage = 'File not found';
  } else if (err.code === 'EACCES') {
    statusCode = 403;
    errorMessage = 'Permission denied';
  }
  
  res.status(statusCode).json({
    success: false,
    error: {
      message: errorMessage,
      type: 'FileError',
      code: err.code || 'FILE_ERROR'
    },
    timestamp: new Date().toISOString()
  });
};

/**
 * Request Timeout Handler
 */
const timeoutHandler = (timeoutMs = 30000) => {
  return (req, res, next) => {
    const timeoutId = setTimeout(() => {
      const error = new Error('Request timeout');
      error.statusCode = 408;
      error.code = 'REQUEST_TIMEOUT';
      next(error);
    }, timeoutMs);

    // Clear timeout when response finishes
    res.on('finish', () => {
      clearTimeout(timeoutId);
    });

    next();
  };
};

/**
 * Rate Limit Error Handler
 */
const rateLimitHandler = (err, req, res, next) => {
  if (err.status === 429) {
    const context = {
      location: 'rate_limit',
      endpoint: req.path,
      userId: req.user?.id,
      ipAddress: req.ip,
      timestamp: new Date().toISOString()
    };
    
    errorHandlingService.logError(err, context);
    
    res.status(429).json({
      success: false,
      error: {
        message: 'Too many requests',
        type: 'RateLimitError',
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfter: err.resetTime ? err.resetTime.getTime() : Date.now()
      },
      timestamp: new Date().toISOString()
    });
  } else {
    next(err);
  }
};

module.exports = {
  enhancedErrorHandler,
  asyncHandler,
  routeErrorHandler,
  timeoutHandler,
  rateLimitHandler
};