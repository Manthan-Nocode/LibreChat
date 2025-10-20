/**
 * Custom Error Classes
 * Provides specific error types for different scenarios
 * 
 * @module utils/errors
 */

/**
 * Base API Error
 * All custom errors extend this class
 */
class APIError extends Error {
  /**
   * @param {string} message - Error message
   * @param {number} statusCode - HTTP status code
   * @param {string} code - Error code for client handling
   */
  constructor(message, statusCode = 500, code = 'API_ERROR') {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Not Found Error (404)
 * Use when a requested resource doesn't exist
 */
class NotFoundError extends APIError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, 404, 'NOT_FOUND');
  }
}

/**
 * Unauthorized Error (401)
 * Use when authentication is required but not provided
 */
class UnauthorizedError extends APIError {
  constructor(message = 'Authentication required') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

/**
 * Forbidden Error (403)
 * Use when user is authenticated but lacks permission
 */
class ForbiddenError extends APIError {
  constructor(message = 'Access denied') {
    super(message, 403, 'FORBIDDEN');
  }
}

/**
 * Validation Error (400)
 * Use when request data fails validation
 */
class ValidationError extends APIError {
  constructor(message = 'Invalid request data', details = null) {
    super(message, 400, 'VALIDATION_ERROR');
    this.details = details;
  }
}

/**
 * Conflict Error (409)
 * Use when request conflicts with current state (e.g., duplicate resource)
 */
class ConflictError extends APIError {
  constructor(message = 'Resource conflict') {
    super(message, 409, 'CONFLICT');
  }
}

/**
 * Rate Limit Error (429)
 * Use when user has exceeded rate limits
 */
class RateLimitError extends APIError {
  constructor(message = 'Too many requests') {
    super(message, 429, 'RATE_LIMIT_EXCEEDED');
  }
}

/**
 * Database Error (500)
 * Use when database operations fail
 */
class DatabaseError extends APIError {
  constructor(message = 'Database operation failed') {
    super(message, 500, 'DATABASE_ERROR');
  }
}

/**
 * External Service Error (502)
 * Use when external API/service fails
 */
class ExternalServiceError extends APIError {
  constructor(service = 'External service', message = 'Service unavailable') {
    super(`${service}: ${message}`, 502, 'EXTERNAL_SERVICE_ERROR');
    this.service = service;
  }
}

/**
 * Bad Request Error (400)
 * Use for general bad request scenarios
 */
class BadRequestError extends APIError {
  constructor(message = 'Bad request') {
    super(message, 400, 'BAD_REQUEST');
  }
}

/**
 * Internal Server Error (500)
 * Use for unexpected server errors
 */
class InternalServerError extends APIError {
  constructor(message = 'Internal server error') {
    super(message, 500, 'INTERNAL_ERROR');
  }
}

module.exports = {
  APIError,
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ValidationError,
  ConflictError,
  RateLimitError,
  DatabaseError,
  ExternalServiceError,
  BadRequestError,
  InternalServerError
};
