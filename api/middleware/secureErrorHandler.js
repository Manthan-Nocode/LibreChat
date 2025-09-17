const { logger } = require('@librechat/data-schemas');

/**
 * Secure Error Handling Middleware
 * Prevents information disclosure and provides consistent error responses
 */
class SecureErrorHandler {
  constructor() {
    // Error types that should be logged but not exposed to clients
    this.sensitiveErrorPatterns = [
      /password/i,
      /secret/i,
      /key/i,
      /token/i,
      /authorization/i,
      /database/i,
      /mongodb/i,
      /mongoose/i,
      /schema/i,
      /connection/i,
      /internal/i,
      /stack/i,
      /trace/i
    ];

    // Error messages that are safe to expose
    this.safeErrorMessages = {
      'ValidationError': 'Invalid request data',
      'CastError': 'Invalid data format',
      'NotFoundError': 'Resource not found',
      'UnauthorizedError': 'Authentication required',
      'ForbiddenError': 'Access denied',
      'BadRequestError': 'Invalid request',
      'ConflictError': 'Resource conflict',
      'RateLimitError': 'Too many requests',
      'ServiceUnavailableError': 'Service temporarily unavailable'
    };
  }

  /**
   * Main error handling middleware
   */
  handleErrors() {
    return (err, req, res, next) => {
      // Generate unique error ID for tracking
      const errorId = this.generateErrorId();
      
      // Log detailed error information
      this.logError(err, req, errorId);
      
      // Determine appropriate response
      const response = this.createErrorResponse(err, req);
      
      // Add error ID to response for tracking
      response.errorId = errorId;
      
      // Set appropriate status code
      const statusCode = this.getStatusCode(err);
      
      // Send secure error response
      res.status(statusCode).json(response);
    };
  }

  /**
   * Generate unique error ID
   */
  generateErrorId() {
    return `err_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Log error with appropriate context
   */
  logError(err, req, errorId) {
    const logContext = {
      errorId,
      method: req.method,
      path: req.path,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      userId: req.user?.id || req.user?._id,
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development'
    };

    // Sanitize error object for logging
    const sanitizedError = this.sanitizeErrorForLogging(err);

    if (this.isOperationalError(err)) {
      // Operational errors (expected) - log as warnings
      logger.warn('Operational error occurred', {
        ...logContext,
        error: sanitizedError,
        level: 'warning'
      });
    } else if (this.isSecurityError(err)) {
      // Security-related errors - log with higher severity
      logger.error('Security error detected', {
        ...logContext,
        error: sanitizedError,
        level: 'security',
        requiresInvestigation: true
      });
    } else {
      // Programming errors (unexpected) - log as errors
      logger.error('Unexpected error occurred', {
        ...logContext,
        error: sanitizedError,
        level: 'error',
        stack: err.stack
      });
    }

    // Additional security monitoring for suspicious patterns
    this.monitorForSuspiciousActivity(err, req, logContext);
  }

  /**
   * Sanitize error object for safe logging
   */
  sanitizeErrorForLogging(err) {
    const sanitized = {
      name: err.name,
      message: this.sanitizeErrorMessage(err.message),
      code: err.code,
      status: err.status,
      path: err.path,
      value: err.value,
      type: err.type
    };

    // Add additional safe properties
    if (err.errors && typeof err.errors === 'object') {
      sanitized.errors = this.sanitizeValidationError(err.errors);
    }

    return sanitized;
  }

  /**
   * Sanitize error message to remove sensitive information
   */
  sanitizeErrorMessage(message) {
    if (typeof message !== 'string') return 'Unknown error';
    
    let sanitized = message;
    
    // Remove sensitive information
    this.sensitiveErrorPatterns.forEach(pattern => {
      sanitized = sanitized.replace(pattern, '[REDACTED]');
    });
    
    // Remove potential stack traces
    sanitized = sanitized.replace(/at\s+.*\n?/g, '');
    
    // Remove file paths
    sanitized = sanitized.replace(/[A-Za-z]:\\[^\\]+\\/g, '[PATH]');
    sanitized = sanitized.replace(/\/[^\/]+\//g, '[PATH]/');
    
    return sanitized.trim() || 'Unknown error occurred';
  }

  /**
   * Sanitize validation errors
   */
  sanitizeValidationError(errors) {
    const sanitized = {};
    
    for (const [field, error] of Object.entries(errors)) {
      sanitized[field] = {
        message: this.sanitizeErrorMessage(error.message),
        value: this.sanitizeValue(error.value),
        type: error.type,
        path: error.path
      };
    }
    
    return sanitized;
  }

  /**
   * Sanitize value for logging
   */
  sanitizeValue(value) {
    if (typeof value !== 'string') return value;
    return this.sanitizeErrorMessage(value);
  }

  /**
   * Create secure error response for client
   */
  createErrorResponse(err, req) {
    const isDevelopment = process.env.NODE_ENV === 'development';
    
    // Base response structure
    const response = {
      success: false,
      message: this.getClientSafeMessage(err),
      timestamp: new Date().toISOString(),
      path: req.path
    };

    // Add validation errors if present (safe for client)
    if (err.errors && typeof err.errors === 'object') {
      response.errors = this.getClientSafeValidationErrors(err.errors);
    }

    // In development, add more debugging information
    if (isDevelopment) {
      response.debug = {
        error: err.name,
        code: err.code,
        stack: err.stack
      };
    }

    return response;
  }

  /**
   * Get client-safe error message
   */
  getClientSafeMessage(err) {
    // Check if it's a known error type with safe message
    const safeMessage = this.safeErrorMessages[err.name];
    if (safeMessage) {
      return safeMessage;
    }

    // Handle specific error types
    if (err.name === 'ValidationError') {
      return 'Request validation failed';
    }

    if (err.name === 'CastError') {
      return 'Invalid data format provided';
    }

    if (err.name === 'MongoError') {
      if (err.code === 11000) {
        return 'Duplicate entry detected';
      }
      return 'Database operation failed';
    }

    if (err.name === 'JsonWebTokenError') {
      return 'Invalid authentication token';
    }

    if (err.name === 'TokenExpiredError') {
      return 'Authentication token expired';
    }

    // Default safe message
    return 'An unexpected error occurred';
  }

  /**
   * Get client-safe validation errors
   */
  getClientSafeValidationErrors(errors) {
    const clientSafe = {};
    
    for (const [field, error] of Object.entries(errors)) {
      clientSafe[field] = {
        message: this.getClientSafeMessage(error),
        field: field,
        type: error.type
      };
    }
    
    return clientSafe;
  }

  /**
   * Determine appropriate HTTP status code
   */
  getStatusCode(err) {
    // If error already has a status code, use it
    if (err.status && typeof err.status === 'number') {
      return err.status;
    }

    // Map error types to status codes
    const statusCodeMap = {
      'ValidationError': 400,
      'CastError': 400,
      'BadRequestError': 400,
      'UnauthorizedError': 401,
      'ForbiddenError': 403,
      'NotFoundError': 404,
      'ConflictError': 409,
      'RateLimitError': 429,
      'ServiceUnavailableError': 503,
      'JsonWebTokenError': 401,
      'TokenExpiredError': 401
    };

    return statusCodeMap[err.name] || 500;
  }

  /**
   * Check if error is operational (expected)
   */
  isOperationalError(err) {
    const operationalErrors = [
      'ValidationError',
      'CastError',
      'NotFoundError',
      'UnauthorizedError',
      'ForbiddenError',
      'BadRequestError',
      'ConflictError',
      'RateLimitError'
    ];

    return operationalErrors.includes(err.name);
  }

  /**
   * Check if error is security-related
   */
  isSecurityError(err) {
    const securityErrors = [
      'UnauthorizedError',
      'ForbiddenError',
      'JsonWebTokenError',
      'TokenExpiredError'
    ];

    // Also check for suspicious patterns in error message
    const suspiciousPatterns = [
      /unauthorized/i,
      /forbidden/i,
      /invalid.*token/i,
      /authentication.*failed/i,
      /access.*denied/i
    ];

    const hasSuspiciousPattern = suspiciousPatterns.some(pattern => 
      pattern.test(err.message || '')
    );

    return securityErrors.includes(err.name) || hasSuspiciousPattern;
  }

  /**
   * Monitor for suspicious activity patterns
   */
  monitorForSuspiciousActivity(err, req, logContext) {
    const suspiciousPatterns = [
      // Multiple authentication failures
      { pattern: /unauthorized/i, weight: 3 },
      { pattern: /invalid.*token/i, weight: 3 },
      { pattern: /authentication.*failed/i, weight: 3 },
      
      // Injection attempts
      { pattern: /injection/i, weight: 5 },
      { pattern: /xss/i, weight: 5 },
      { pattern: /csrf/i, weight: 5 },
      
      // Rate limiting
      { pattern: /rate.*limit/i, weight: 2 },
      
      // Database errors that might indicate attacks
      { pattern: /duplicate.*key/i, weight: 2 },
      { pattern: /syntax.*error/i, weight: 4 }
    ];

    let threatScore = 0;
    const detectedPatterns = [];

    suspiciousPatterns.forEach(({ pattern, weight }) => {
      if (pattern.test(err.message || '')) {
        threatScore += weight;
        detectedPatterns.push(pattern.toString());
      }
    });

    // If threat score is significant, log security event
    if (threatScore >= 5) {
      logger.error('Suspicious activity detected', {
        ...logContext,
        threatScore,
        detectedPatterns,
        requiresInvestigation: true,
        securityLevel: threatScore >= 10 ? 'critical' : 'high'
      });
    }
  }

  /**
   * Create 404 handler for unknown routes
   */
  handleNotFound() {
    return (req, res) => {
      const errorId = this.generateErrorId();
      
      logger.warn('404 Not Found', {
        errorId,
        method: req.method,
        path: req.path,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });

      res.status(404).json({
        success: false,
        message: 'Resource not found',
        errorId,
        path: req.path,
        timestamp: new Date().toISOString()
      });
    };
  }

  /**
   * Create custom error with additional context
   */
  createError(message, type = 'Error', statusCode = 500, details = {}) {
    const error = new Error(message);
    error.name = type;
    error.status = statusCode;
    error.details = details;
    error.timestamp = new Date().toISOString();
    
    return error;
  }
}

module.exports = new SecureErrorHandler();