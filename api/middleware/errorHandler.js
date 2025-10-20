const { logger } = require('@librechat/data-schemas');

class ErrorHandler {
  static handleExtensionLabsError(error, req, res, next) {
    const errorId = require('crypto').randomUUID();
    const userId = req.user?.id;
    const userRole = req.user?.role;
    const path = req.path;
    const method = req.method;

    const errorLog = {
      errorId,
      timestamp: new Date(),
      path,
      method,
      userId,
      userRole,
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
        code: error.code,
        status: error.status
      },
      request: {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        params: req.params,
        query: req.query
      }
    };

    logger.error('ExtensionLabs admin error:', errorLog);

    const errorMap = {
      'ValidationError': { status: 400, type: 'VALIDATION_ERROR' },
      'CastError': { status: 400, type: 'INVALID_DATA' },
      'MongoError': { status: 500, type: 'DATABASE_ERROR' },
      'MongoServerError': { status: 500, type: 'DATABASE_ERROR' },
      'MongooseError': { status: 500, type: 'DATABASE_ERROR' },
      'TRANSACTION_FAILED': { status: 500, type: 'TRANSACTION_ERROR' },
      'QUOTA_EXCEEDED': { status: 429, type: 'QUOTA_LIMIT' },
      'BUDGET_EXCEEDED': { status: 429, type: 'BUDGET_LIMIT' },
      'UNAUTHORIZED': { status: 401, type: 'AUTHENTICATION_ERROR' },
      'FORBIDDEN': { status: 403, type: 'AUTHORIZATION_ERROR' },
      'NOT_FOUND': { status: 404, type: 'RESOURCE_NOT_FOUND' }
    };

    const errorInfo = errorMap[error.name] || errorMap[error.code] ||
      { status: error.status || 500, type: 'INTERNAL_ERROR' };

    const userMessage = this.getUserFriendlyMessage(errorInfo.type, error.message);

    res.status(errorInfo.status).json({
      success: false,
      error: {
        type: errorInfo.type,
        message: userMessage,
        errorId,
        timestamp: new Date().toISOString(),
        details: process.env.NODE_ENV === 'development' ? {
          debugMessage: error.message,
          stack: error.stack
        } : undefined
      }
    });
  }

  static getUserFriendlyMessage(errorType, originalMessage) {
    const messages = {
      'VALIDATION_ERROR': 'The data provided is invalid. Please check your input.',
      'INVALID_DATA': 'Invalid data format. Please ensure all fields are correct.',
      'DATABASE_ERROR': 'A database error occurred. Please try again later.',
      'TRANSACTION_ERROR': 'Unable to complete your request. Please try again.',
      'QUOTA_LIMIT': 'You have exceeded your usage quota. Please contact your administrator.',
      'BUDGET_LIMIT': 'Budget limit exceeded. Cannot perform this operation.',
      'AUTHENTICATION_ERROR': 'Authentication required. Please log in and try again.',
      'AUTHORIZATION_ERROR': 'You do not have permission to perform this action.',
      'RESOURCE_NOT_FOUND': 'The requested resource was not found.',
      'INTERNAL_ERROR': 'An internal server error occurred. Please try again later.'
    };

    return messages[errorType] || 'An error occurred. Please try again.';
  }

  static handleAsync(handler) {
    return async (req, res, next) => {
      try {
        await handler(req, res, next);
      } catch (error) {
        ErrorHandler.handleExtensionLabsError(error, req, res, next);
      }
    };
  }

  static handleValidation(schema) {
    return (req, res, next) => {
      const { error } = schema.validate(req.body);
      if (error) {
        const validationError = new Error('Validation failed');
        validationError.name = 'ValidationError';
        validationError.details = error.details;
        ErrorHandler.handleExtensionLabsError(validationError, req, res, next);
        return;
      }
      next();
    };
  }

  static logAdminAction(userId, action, details = {}) {
    logger.info('ExtensionLabs admin action', {
      userId,
      action,
      details,
      timestamp: new Date(),
      level: 'ADMIN_ACTION'
    });
  }

  static isCriticalError(error) {
    const criticalErrors = [
      'MongoNetworkError',
      'MongoTimeoutError',
      'MongoServerError',
      'MongoConnectionClosedError',
      'OutOfMemoryError',
      'UnhandledPromiseRejectionWarning'
    ];

    return criticalErrors.includes(error.name) ||
           error.message.includes('ECONNRESET') ||
           error.message.includes('ETIMEDOUT') ||
           error.message.includes('connection failed');
  }
}

module.exports = ErrorHandler;