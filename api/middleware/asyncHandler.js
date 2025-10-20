/**
 * Async Route Handler Wrapper
 * Automatically catches errors in async route handlers
 * 
 * @module middleware/asyncHandler
 */

const logger = require('../config/winston');

/**
 * Error types mapping for consistent error responses
 */
const ERROR_TYPES = {
  ValidationError: { 
    status: 400, 
    code: 'VALIDATION_ERROR', 
    message: 'Invalid request data' 
  },
  CastError: { 
    status: 400, 
    code: 'INVALID_ID', 
    message: 'Invalid ID format' 
  },
  MongoError: { 
    status: 500, 
    code: 'DATABASE_ERROR', 
    message: 'Database operation failed' 
  },
  JsonWebTokenError: { 
    status: 401, 
    code: 'INVALID_TOKEN', 
    message: 'Invalid authentication token' 
  },
  TokenExpiredError: { 
    status: 401, 
    code: 'TOKEN_EXPIRED', 
    message: 'Token has expired' 
  },
  MulterError: { 
    status: 400, 
    code: 'FILE_UPLOAD_ERROR', 
    message: 'File upload failed' 
  }
};

/**
 * Wraps async route handlers with automatic error handling
 * Catches all errors and formats consistent error responses
 * 
 * @param {Function} fn - Async route handler function
 * @returns {Function} Wrapped handler with error handling
 * 
 * @example
 * // Instead of:
 * router.get('/users', async (req, res) => {
 *   try {
 *     const users = await User.find();
 *     res.json(users);
 *   } catch (error) {
 *     res.status(500).json({ error: error.message });
 *   }
 * });
 * 
 * // Use:
 * router.get('/users', asyncHandler(async (req, res) => {
 *   const users = await User.find();
 *   res.json({ success: true, data: users });
 * }));
 */
const asyncHandler = (fn) => {
  return async (req, res, next) => {
    try {
      await fn(req, res, next);
    } catch (error) {
      // Log error with full context
      logger.error('Route handler error:', error.message);
      logger.error('Error details:', {
        path: req.path,
        method: req.method,
        userId: req.user?.id,
        companyId: req.user?.companyId,
        body: sanitizeLogData(req.body),
        query: req.query,
        error: {
          name: error.name,
          message: error.message,
          details: error.details || null,
          stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
          code: error.code
        }
      });

      // Determine error type and response
      const errorInfo = getErrorInfo(error);
      
      // Send error response
      res.status(errorInfo.status).json({
        success: false,
        error: errorInfo.message,
        code: errorInfo.code,
        ...(process.env.NODE_ENV === 'development' && {
          debug: {
            message: error.message,
            stack: error.stack,
            name: error.name
          }
        })
      });
    }
  };
};

/**
 * Determine error type and construct response info
 * @param {Error} error - Error object
 * @returns {Object} Error response info with status, code, and message
 */
function getErrorInfo(error) {
  // Handle custom API errors FIRST (if error has statusCode property)
  // This takes priority over generic ERROR_TYPES mapping
  if (error.statusCode) {
    return {
      status: error.statusCode,
      code: error.code || 'API_ERROR',
      message: error.message || 'An error occurred'
    };
  }

  // Check for known error types
  const errorType = ERROR_TYPES[error.name];
  if (errorType) {
    return errorType;
  }

  // Handle MongoDB duplicate key error
  if (error.name === 'MongoError' && error.code === 11000) {
    return {
      status: 409,
      code: 'DUPLICATE_ERROR',
      message: 'Resource already exists'
    };
  }

  // Handle Mongoose validation errors with detailed messages
  if (error.name === 'ValidationError' && error.errors) {
    const messages = Object.values(error.errors).map(err => err.message);
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: messages.join(', ')
    };
  }

  // Default to internal server error
  return {
    status: 500,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred'
  };
}

/**
 * Sanitize sensitive data from logs
 * Redacts sensitive fields to prevent credential leakage in logs
 * 
 * @param {Object} data - Data to sanitize
 * @returns {Object} Sanitized data with sensitive fields redacted
 */
function sanitizeLogData(data) {
  if (!data) return {};
  
  const sensitiveFields = [
    'password', 
    'token', 
    'apiKey', 
    'secret', 
    'authorization',
    'cookie',
    'session'
  ];
  
  const sanitized = { ...data };
  
  Object.keys(sanitized).forEach(key => {
    if (sensitiveFields.some(field => key.toLowerCase().includes(field))) {
      sanitized[key] = '[REDACTED]';
    }
  });
  
  return sanitized;
}

module.exports = asyncHandler;
