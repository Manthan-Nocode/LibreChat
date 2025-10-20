const Joi = require('joi');
const { logger } = require('@librechat/data-schemas');

// Input sanitization helpers
const sanitizeInput = (input) => {
  if (typeof input !== 'string') return input;

  return input
    .trim()
    .replace(/[<>]/g, '') // Remove potential HTML/XML tags
    .replace(/javascript:/gi, '') // Remove JavaScript protocol
    .replace(/on\w+\s*=/gi, '') // Remove event handlers
    .replace(/['"\\]/g, ''); // Remove quotes and backslashes
};

const sanitizeObject = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;

  const sanitized = Array.isArray(obj) ? [] : {};

  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      sanitized[key] = sanitizeInput(value);
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeObject(value);
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
};

// Validation schemas
const userUpdateSchema = Joi.object({
  role: Joi.string().valid('USER', 'STUDENT', 'FACULTY', 'ADMIN', 'SUPER_ADMIN').optional(),
  department: Joi.string().max(100).optional(),
  status: Joi.string().valid('active', 'inactive').optional(),
  name: Joi.string().min(2).max(100).optional(),
  email: Joi.string().email().optional()
});

const quotaUpdateSchema = Joi.object({
  monthlyBudget: Joi.number().min(0).max(100000).optional(),
  dailyTokenLimit: Joi.number().min(0).max(1000000).optional(),
  premiumQuota: Joi.number().min(0).max(100000).optional(),
  tokenQuota: Joi.number().min(0).max(10000000).optional(),
  dailyRequests: Joi.number().min(0).max(10000).optional(),
  dailyTokens: Joi.number().min(0).max(1000000).optional(),
  unlimitedAccess: Joi.boolean().optional(),
  notes: Joi.string().max(500).optional()
});

const budgetUpdateSchema = Joi.object({
  department: Joi.string().required().max(100),
  budgetPeriod: Joi.string().valid('monthly', 'semester', 'yearly').optional(),
  allocations: Joi.object({
    total: Joi.number().min(0).required(),
    premium: Joi.number().min(0).optional(),
    costOptimized: Joi.number().min(0).optional(),
    emergency: Joi.number().min(0).default(0)
  }).required(),
  limits: Joi.object({
    userCount: Joi.number().min(0).optional(),
    requestsPerUser: Joi.number().min(0).optional(),
    tokensPerUser: Joi.number().min(0).optional()
  }).optional(),
  alerts: Joi.object({
    enabled: Joi.boolean().default(true),
    thresholds: Joi.object({
      warning: Joi.number().min(0).max(100).default(75),
      critical: Joi.number().min(0).max(100).default(90),
      emergency: Joi.number().min(0).max(100).default(95)
    }).optional(),
    recipients: Joi.array().items(
      Joi.object({
        email: Joi.string().email().required(),
        role: Joi.string().valid('admin', 'department_head', 'finance').required()
      })
    ).optional()
  }).optional()
});

const analyticsQuerySchema = Joi.object({
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date().iso().optional(),
  groupBy: Joi.string().valid('hour', 'day', 'week', 'month').default('day'),
  department: Joi.string().max(100).optional(),
  model: Joi.string().max(50).optional(),
  userRole: Joi.string().valid('student', 'faculty', 'admin').optional(),
  timeframe: Joi.string().valid('1h', '24h', '7d', '30d').default('24h')
});

const userIdSchema = Joi.object({
  userId: Joi.string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .required()
    .messages({
      'string.pattern.base': 'Invalid user ID format',
      'any.required': 'User ID is required'
    })
});

// Validation middleware factory
const validateRequest = (schema) => {
  return (req, res, next) => {
    try {
      // Sanitize input first
      req.body = sanitizeObject(req.body);
      req.query = sanitizeObject(req.query);
      req.params = sanitizeObject(req.params);

      const { error, value } = schema.validate({
        body: req.body,
        query: req.query,
        params: req.params
      }, {
        abortEarly: false,
        stripUnknown: true,
        allowUnknown: false
      });

      if (error) {
        const validationError = new Error('Validation failed');
        validationError.name = 'ValidationError';
        validationError.details = error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message,
          value: detail.value
        }));

        logger.warn('Validation failed:', {
          ip: req.ip,
          userId: req.user?.id,
          path: req.path,
          errors: validationError.details
        });

        return res.status(400).json({
          success: false,
          error: 'Validation failed',
          code: 'VALIDATION_ERROR',
          details: validationError.details
        });
      }

      // Update request with validated data
      req.validatedData = value;
      next();

    } catch (err) {
      logger.error('Validation middleware error:', err);
      res.status(500).json({
        success: false,
        error: 'Internal validation error',
        code: 'VALIDATION_ERROR'
      });
    }
  };
};

// Route-specific validation middleware
const validateUserId = (req, res, next) => {
  const { userId } = req.params;

  if (!userId || !/^[0-9a-fA-F]{24}$/.test(userId)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid user ID format',
      code: 'INVALID_USER_ID'
    });
  }

  next();
};

const validateQuotaUpdate = (req, res, next) => {
  const { error, value } = quotaUpdateSchema.validate(req.body, {
    abortEarly: false,
    stripUnknown: true
  });

  if (error) {
    return res.status(400).json({
      success: false,
      error: 'Invalid quota data',
      code: 'INVALID_QUOTA_DATA',
      details: error.details
    });
  }

  // Additional business logic validation
  if (value.monthlyBudget !== undefined && value.monthlyBudget > 100000) {
    return res.status(400).json({
      success: false,
      error: 'Monthly budget cannot exceed $100,000',
      code: 'BUDGET_TOO_HIGH'
    });
  }

  if (value.dailyTokenLimit !== undefined && value.dailyTokenLimit > 1000000) {
    return res.status(400).json({
      success: false,
      error: 'Daily token limit cannot exceed 1,000,000',
      code: 'TOKEN_LIMIT_TOO_HIGH'
    });
  }

  req.validatedData = value;
  next();
};

const validateAnalyticsQuery = (req, res, next) => {
  const { error, value } = analyticsQuerySchema.validate(req.query, {
    abortEarly: false,
    stripUnknown: true
  });

  if (error) {
    return res.status(400).json({
      success: false,
      error: 'Invalid analytics query parameters',
      code: 'INVALID_ANALYTICS_QUERY',
      details: error.details
    });
  }

  // Validate date range
  if (value.startDate && value.endDate) {
    const start = new Date(value.startDate);
    const end = new Date(value.endDate);
    const maxRange = 365 * 24 * 60 * 60 * 1000; // 1 year

    if (end - start > maxRange) {
      return res.status(400).json({
        success: false,
        error: 'Date range cannot exceed 1 year',
        code: 'DATE_RANGE_TOO_LARGE'
      });
    }

    if (start > end) {
      return res.status(400).json({
        success: false,
        error: 'Start date must be before end date',
        code: 'INVALID_DATE_RANGE'
      });
    }
  }

  req.validatedData = value;
  next();
};

// SQL injection detection
const detectSqlInjection = (input) => {
  if (typeof input !== 'string') return false;

  const sqlPatterns = [
    /(\s|^)(select|insert|update|delete|drop|create|alter|truncate|exec|execute)(\s|$)/gi,
    /(\s|^)(union|join|where|having|group\s+by|order\s+by)(\s|$)/gi,
    /[';]/gi,
    /(\s|^)(or|and)(\s+)(\d+\s*=\s*\d+|\w+\s*=\s*\w+)/gi
  ];

  return sqlPatterns.some(pattern => pattern.test(input));
};

// NoSQL injection detection
const detectNoSqlInjection = (input) => {
  if (typeof input !== 'string') return false;

  const nosqlPatterns = [
    /\$where/gi,
    /\$ne/gi,
    /\$gt/gi,
    /\$lt/gi,
    /\$gte/gi,
    /\$lte/gi,
    /\$in/gi,
    /\$nin/gi,
    /\$exists/gi,
    /\$regex/gi,
    /javascript\s*:/gi,
    /document\./gi,
    /db\./gi
  ];

  return nosqlPatterns.some(pattern => pattern.test(input));
};

// XSS detection
const detectXss = (input) => {
  if (typeof input !== 'string') return false;

  const xssPatterns = [
    /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
    /javascript\s*:/gi,
    /on\w+\s*=/gi,
    /<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi,
    /<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi,
    /<embed\b[^>]*>/gi,
    /<applet\b[^>]*>/gi
  ];

  return xssPatterns.some(pattern => pattern.test(input));
};

// Comprehensive security validation middleware
const securityValidation = (req, res, next) => {
  const validateInput = (input, field) => {
    if (typeof input === 'string') {
      if (detectSqlInjection(input)) {
        logger.warn('SQL injection attempt detected:', {
          ip: req.ip,
          userId: req.user?.id,
          path: req.path,
          field,
          input
        });
        return false;
      }

      if (detectNoSqlInjection(input)) {
        logger.warn('NoSQL injection attempt detected:', {
          ip: req.ip,
          userId: req.user?.id,
          path: req.path,
          field,
          input
        });
        return false;
      }

      if (detectXss(input)) {
        logger.warn('XSS attempt detected:', {
          ip: req.ip,
          userId: req.user?.id,
          path: req.path,
          field,
          input
        });
        return false;
      }
    } else if (typeof input === 'object' && input !== null) {
      for (const [key, value] of Object.entries(input)) {
        if (!validateInput(value, `${field}.${key}`)) {
          return false;
        }
      }
    }

    return true;
  };

  // Validate all input sources
  if (!validateInput(req.body, 'body') ||
      !validateInput(req.query, 'query') ||
      !validateInput(req.params, 'params')) {
    return res.status(400).json({
      success: false,
      error: 'Invalid input detected',
      code: 'SECURITY_VIOLATION'
    });
  }

  next();
};

module.exports = {
  validateRequest,
  validateUserId,
  validateQuotaUpdate,
  validateAnalyticsQuery,
  securityValidation,
  userUpdateSchema,
  quotaUpdateSchema,
  budgetUpdateSchema,
  analyticsQuerySchema,
  userIdSchema,
  sanitizeInput,
  sanitizeObject
};