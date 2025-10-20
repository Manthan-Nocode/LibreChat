const { logger } = require('@librechat/data-schemas');

/**
 * Sanitizes error responses to prevent information disclosure
 * Logs full error details server-side while sending safe messages to clients
 *
 * @param {Error} error - The error object
 * @param {object} req - Express request object
 * @param {object} context - Additional context for logging
 * @returns {object} Sanitized error response safe for client
 */
const sanitizeError = (error, req = {}, context = {}) => {
  // Log full error details server-side for debugging
  logger.error(`[${context.operation || 'Error'}]`, {
    message: error.message,
    stack: error.stack,
    name: error.name,
    code: error.code,
    url: req.url,
    method: req.method,
    userId: req.user?.id,
    ip: req.ip,
    timestamp: new Date().toISOString(),
    ...context,
  });

  // In production, send generic error messages
  if (process.env.NODE_ENV === 'production') {
    // Categorize errors and return appropriate safe messages
    const errorCategories = {
      // MongoDB/Database errors
      MongoError: 'Database operation failed',
      ValidationError: 'Invalid data provided',
      CastError: 'Invalid data format',

      // Authentication/Authorization errors
      UnauthorizedError: 'Authentication required',
      ForbiddenError: 'Access denied',
      JsonWebTokenError: 'Invalid authentication token',
      TokenExpiredError: 'Authentication token expired',

      // Client errors (safe to expose status)
      BadRequestError: 'Invalid request',
      NotFoundError: 'Resource not found',
    };

    const safeMessage = errorCategories[error.name] || 'An error occurred';

    // Determine appropriate HTTP status code
    const statusCode = error.statusCode || error.status || 500;

    return {
      success: false,
      message: statusCode >= 400 && statusCode < 500 ? error.message : safeMessage,
      status: statusCode,
    };
  }

  // In development, provide detailed error information for debugging
  return {
    success: false,
    message: error.message,
    error: {
      name: error.name,
      code: error.code,
      stack: error.stack,
    },
    status: error.statusCode || error.status || 500,
  };
};

/**
 * Express middleware for handling errors with sanitization
 * Use as the final error handler in Express app
 */
const errorSanitizerMiddleware = (err, req, res, next) => {
  const sanitized = sanitizeError(err, req, { middleware: true });
  res.status(sanitized.status).json(sanitized);
};

/**
 * Wraps async route handlers to catch errors and sanitize them
 * @param {Function} fn - Async route handler
 * @returns {Function} Wrapped handler with error sanitization
 */
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch((error) => {
      const sanitized = sanitizeError(error, req, { handler: 'asyncHandler' });
      res.status(sanitized.status).json(sanitized);
    });
  };
};

module.exports = {
  sanitizeError,
  errorSanitizerMiddleware,
  asyncHandler,
};
