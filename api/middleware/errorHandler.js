const { getUniversityErrorHandler } = require('../services/UniversityErrorHandler');

/**
 * Express Error Handling Middleware
 * Provides comprehensive error handling for Express routes
 */

/**
 * Async error wrapper for route handlers
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Global error handling middleware
 */
function errorHandler(err, req, res, next) {
  const errorHandler = getUniversityErrorHandler();
  
  // Skip if headers already sent
  if (res.headersSent) {
    return next(err);
  }
  
  // Context for error handling
  const context = {
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user?._id,
    userRole: req.user?.role,
    department: req.user?.department,
    body: req.method !== 'GET' ? sanitizeBody(req.body) : undefined,
    params: req.params,
    query: req.query
  };
  
  // Handle the error
  const errorResponse = errorHandler.handleError(err, context, {
    includeStack: process.env.NODE_ENV === 'development',
    includeContext: req.user?.role === 'UNIVERSITY_ADMIN'
  });
  
  // Set appropriate HTTP status code
  const statusCode = getStatusCode(errorResponse.error.category);
  
  res.status(statusCode).json(errorResponse);
}

/**
 * Get HTTP status code based on error category
 */
function getStatusCode(category) {
  const statusCodes = {
    'validation': 400,
    'authentication': 401,
    'authorization': 403,
    'database': 500,
    'network': 503,
    'websocket': 500,
    'business_logic': 422,
    'external_service': 502,
    'system': 500,
    'unknown': 500
  };
  
  return statusCodes[category] || 500;
}

/**
 * Sanitize request body for logging
 */
function sanitizeBody(body) {
  if (!body || typeof body !== 'object') {
    return body;
  }
  
  const sensitiveFields = ['password', 'token', 'secret', 'key', 'auth'];
  const sanitized = { ...body };
  
  Object.keys(sanitized).forEach(key => {
    if (sensitiveFields.some(field => key.toLowerCase().includes(field))) {
      sanitized[key] = '[REDACTED]';
    }
  });
  
  return sanitized;
}

/**
 * Request validation middleware
 */
function validateRequest(schema) {
  return (req, res, next) => {
    const { error } = schema.validate(req.body, { 
      abortEarly: false,
      stripUnknown: true
    });
    
    if (error) {
      const validationError = new Error('Validation failed');
      validationError.name = 'ValidationError';
      validationError.details = error.details;
      
      const errorHandler = getUniversityErrorHandler();
      const errorResponse = errorHandler.handleError(validationError, {
        validationDetails: error.details,
        body: req.body
      });
      
      return res.status(400).json(errorResponse);
    }
    
    next();
  };
}

/**
 * Route not found handler
 */
function notFoundHandler(req, res, next) {
  const errorHandler = getUniversityErrorHandler();
  const error = new Error(`Route not found: ${req.method} ${req.url}`);
  error.name = 'NotFoundError';
  
  const errorResponse = errorHandler.handleError(error, {
    url: req.url,
    method: req.method,
    ip: req.ip
  });
  
  res.status(404).json(errorResponse);
}

/**
 * Rate limit exceeded handler
 */
function rateLimitHandler(req, res, next) {
  const errorHandler = getUniversityErrorHandler();
  const error = new Error('Rate limit exceeded');
  error.name = 'RateLimitError';
  
  const errorResponse = errorHandler.handleError(error, {
    ip: req.ip,
    userId: req.user?._id,
    endpoint: req.url
  });
  
  res.status(429).json(errorResponse);
}

/**
 * Database error handler
 */
function databaseErrorHandler(error, req, res, next) {
  const errorHandler = getUniversityErrorHandler();
  
  const context = {
    operation: req.method,
    collection: req.params?.collection,
    query: req.query,
    userId: req.user?._id
  };
  
  const errorResponse = errorHandler.handleError(error, context);
  
  res.status(500).json(errorResponse);
}

/**
 * Authentication error handler
 */
function authenticationErrorHandler(error, req, res, next) {
  const errorHandler = getUniversityErrorHandler();
  
  const context = {
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    token: req.headers?.authorization ? '[PRESENT]' : '[MISSING]'
  };
  
  const errorResponse = errorHandler.handleError(error, context);
  
  res.status(401).json(errorResponse);
}

/**
 * Authorization error handler
 */
function authorizationErrorHandler(error, req, res, next) {
  const errorHandler = getUniversityErrorHandler();
  
  const context = {
    userId: req.user?._id,
    userRole: req.user?.role,
    department: req.user?.department,
    requiredRole: error.requiredRole,
    requiredDepartment: error.requiredDepartment,
    resource: req.url
  };
  
  const errorResponse = errorHandler.handleError(error, context);
  
  res.status(403).json(errorResponse);
}

/**
 * Business logic error handler
 */
function businessLogicErrorHandler(error, req, res, next) {
  const errorHandler = getUniversityErrorHandler();
  
  const context = {
    userId: req.user?._id,
    operation: req.body?.operation,
    businessRule: error.rule,
    entityType: error.entityType,
    entityId: error.entityId
  };
  
  const errorResponse = errorHandler.handleError(error, context);
  
  res.status(422).json(errorResponse);
}

/**
 * WebSocket error handler
 */
function websocketErrorHandler(error, socket) {
  const errorHandler = getUniversityErrorHandler();
  
  const context = {
    socketId: socket.id,
    userId: socket.user?._id,
    userRole: socket.user?.role,
    event: error.event,
    data: error.data
  };
  
  const errorResponse = errorHandler.handleError(error, context);
  
  // Send error to client
  socket.emit('error', errorResponse);
  
  // Log the error
  console.error('[WebSocketErrorHandler]', errorResponse);
}

/**
 * External service error handler
 */
function externalServiceErrorHandler(error, serviceName, req, res, next) {
  const errorHandler = getUniversityErrorHandler();
  
  const context = {
    service: serviceName,
    endpoint: error.config?.url,
    method: error.config?.method,
    statusCode: error.response?.status,
    userId: req.user?._id,
    requestPayload: error.config?.data
  };
  
  const errorResponse = errorHandler.handleError(error, context);
  
  res.status(502).json(errorResponse);
}

/**
 * Create custom error classes
 */
class ValidationError extends Error {
  constructor(message, details) {
    super(message);
    this.name = 'ValidationError';
    this.details = details;
  }
}

class AuthenticationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AuthenticationError';
  }
}

class AuthorizationError extends Error {
  constructor(message, requiredRole, requiredDepartment) {
    super(message);
    this.name = 'AuthorizationError';
    this.requiredRole = requiredRole;
    this.requiredDepartment = requiredDepartment;
  }
}

class BusinessRuleError extends Error {
  constructor(message, rule, entityType, entityId) {
    super(message);
    this.name = 'BusinessRuleError';
    this.rule = rule;
    this.entityType = entityType;
    this.entityId = entityId;
  }
}

class RateLimitError extends Error {
  constructor(message) {
    super(message);
    this.name = 'RateLimitError';
  }
}

class ExternalServiceError extends Error {
  constructor(message, service, endpoint) {
    super(message);
    this.name = 'ExternalServiceError';
    this.service = service;
    this.endpoint = endpoint;
  }
}

module.exports = {
  asyncHandler,
  errorHandler,
  notFoundHandler,
  validateRequest,
  rateLimitHandler,
  databaseErrorHandler,
  authenticationErrorHandler,
  authorizationErrorHandler,
  businessLogicErrorHandler,
  websocketErrorHandler,
  externalServiceErrorHandler,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  BusinessRuleError,
  RateLimitError,
  ExternalServiceError
};