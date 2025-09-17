const { body, query, param, validationResult } = require('express-validator');
const { logger } = require('@librechat/data-schemas');

/**
 * Comprehensive input validation middleware
 * Protects against XSS, NoSQL injection, command injection, and other input-based attacks
 */
class InputValidationMiddleware {
  constructor() {
    this.sanitizers = {
      // String sanitization
      string: (value) => {
        if (typeof value !== 'string') return value;
        return value
          .trim()
          .replace(/[<>]/g, '') // Remove potential HTML tags
          .replace(/[{}]/g, '') // Remove potential NoSQL operators
          .replace(/[$]/g, ''); // Remove potential command injection
      },
      
      // Email sanitization
      email: (value) => {
        if (typeof value !== 'string') return value;
        return value.toLowerCase().trim();
      },
      
      // Numeric sanitization
      number: (value) => {
        if (typeof value === 'number') return value;
        const num = parseFloat(value);
        return isNaN(num) ? null : num;
      },
      
      // Boolean sanitization
      boolean: (value) => {
        if (typeof value === 'boolean') return value;
        if (typeof value === 'string') {
          return value.toLowerCase() === 'true' || value === '1';
        }
        return Boolean(value);
      },
      
      // Array sanitization
      array: (value) => {
        if (!Array.isArray(value)) return [];
        return value.filter(item => item !== null && item !== undefined);
      },
      
      // Object sanitization
      object: (value) => {
        if (typeof value !== 'object' || value === null) return {};
        const sanitized = {};
        for (const [key, val] of Object.entries(value)) {
          if (val !== null && val !== undefined) {
            sanitized[key] = this.sanitizers.string(val);
          }
        }
        return sanitized;
      }
    };
  }

  /**
   * Generic validation handler
   */
  validateRequest(req, res, next) {
    const errors = validationResult(req);
    
    if (!errors.isEmpty()) {
      const sanitizedErrors = errors.array().map(error => ({
        field: error.path,
        message: error.msg,
        value: this.sanitizeForLogging(error.value),
        type: error.type
      }));

      logger.warn('Input validation failed', {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        path: req.path,
        method: req.method,
        errors: sanitizedErrors
      });

      return res.status(400).json({
        success: false,
        message: 'Input validation failed',
        errors: sanitizedErrors,
        requestId: req.requestId
      });
    }
    
    next();
  }

  /**
   * Sanitize value for safe logging
   */
  sanitizeForLogging(value) {
    if (typeof value !== 'string') return '[REDACTED]';
    return value.replace(/password|token|key|secret/gi, '[REDACTED]');
  }

  /**
   * Common validation rules
   */
  get commonRules() {
    return {
      // User ID validation
      userId: [
        param('userId')
          .isMongoId()
          .withMessage('Invalid user ID format')
          .custom((value) => {
            // Additional validation to prevent NoSQL injection
            if (value.includes('$') || value.includes('.')) {
              throw new Error('Invalid user ID format');
            }
            return true;
          })
      ],

      // Email validation
      email: [
        body('email')
          .isEmail()
          .withMessage('Valid email address is required')
          .normalizeEmail()
          .custom((value) => {
            // Prevent email injection attacks
            if (value.includes('$') || value.includes('{') || value.includes('}')) {
              throw new Error('Invalid email format');
            }
            return true;
          })
      ],

      // Name validation
      name: [
        body('name')
          .isLength({ min: 2, max: 100 })
          .withMessage('Name must be between 2 and 100 characters')
          .matches(/^[a-zA-Z\s'-]+$/)
          .withMessage('Name can only contain letters, spaces, hyphens, and apostrophes')
          .custom((value) => {
            // Prevent script injection
            if (/[<>{}$]/.test(value)) {
              throw new Error('Name contains invalid characters');
            }
            return true;
          })
      ],

      // Pagination validation
      pagination: [
        query('page')
          .optional()
          .isInt({ min: 1 })
          .withMessage('Page must be a positive integer')
          .toInt(),
        
        query('limit')
          .optional()
          .isInt({ min: 1, max: 100 })
          .withMessage('Limit must be between 1 and 100')
          .toInt(),
        
        query('sortBy')
          .optional()
          .matches(/^[a-zA-Z_]+$/)
          .withMessage('Invalid sort field'),
        
        query('sortOrder')
          .optional()
          .isIn(['asc', 'desc'])
          .withMessage('Sort order must be asc or desc')
      ],

      // Search validation
      search: [
        query('search')
          .optional()
          .isLength({ min: 1, max: 100 })
          .withMessage('Search term must be between 1 and 100 characters')
          .custom((value) => {
            // Prevent search injection attacks
            if (/[<>{}$]/.test(value)) {
              throw new Error('Search term contains invalid characters');
            }
            return true;
          })
      ]
    };
  }

  /**
   * University-specific validation rules
   */
  get universityRules() {
    return {
      // Department validation
      department: [
        body('department')
          .isLength({ min: 2, max: 50 })
          .withMessage('Department name must be between 2 and 50 characters')
          .matches(/^[a-zA-Z\s&-]+$/)
          .withMessage('Department can only contain letters, spaces, hyphens, and ampersands')
      ],

      // Budget validation
      budget: [
        body('budget')
          .isFloat({ min: 0 })
          .withMessage('Budget must be a positive number')
          .custom((value) => {
            if (value > 1000000) { // $1M limit
              throw new Error('Budget cannot exceed $1,000,000');
            }
            return true;
          })
      ],

      // Role validation
      role: [
        body('role')
          .isIn(['USER', 'ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_ADMIN'])
          .withMessage('Invalid role specified')
      ],

      // University role validation
      universityRole: [
        body('universityRole')
          .isIn(['USER', 'ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT'])
          .withMessage('Invalid university role specified')
      ]
    };
  }

  /**
   * API endpoint specific validation chains
   */
  get endpointRules() {
    return {
      // User registration
      register: [
        ...this.commonRules.email,
        ...this.commonRules.name,
        body('password')
          .isLength({ min: 12 })
          .withMessage('Password must be at least 12 characters long')
      ],

      // User login
      login: [
        body('email')
          .isEmail()
          .withMessage('Valid email is required'),
        body('password')
          .notEmpty()
          .withMessage('Password is required')
      ],

      // Message validation
      message: [
        body('content')
          .isLength({ min: 1, max: 50000 })
          .withMessage('Message must be between 1 and 50,000 characters')
          .custom((value) => {
            // Prevent injection attacks in messages
            const dangerousPatterns = [
              /<script/i,
              /javascript:/i,
              /on\w+\s*=/i,
              /[{}$]/g
            ];
            
            for (const pattern of dangerousPatterns) {
              if (pattern.test(value)) {
                throw new Error('Message contains potentially dangerous content');
              }
            }
            return true;
          })
      ],

      // File upload validation
      fileUpload: [
        body('filename')
          .isLength({ min: 1, max: 255 })
          .withMessage('Filename must be between 1 and 255 characters')
          .custom((value) => {
            // Prevent path traversal attacks
            if (value.includes('..') || value.includes('/') || value.includes('\\')) {
              throw new Error('Invalid filename');
            }
            return true;
          })
      ]
    };
  }

  /**
   * Apply sanitization to request body
   */
  sanitizeRequestBody(req, res, next) {
    if (req.body && typeof req.body === 'object') {
      req.body = this.sanitizeObject(req.body);
    }
    
    if (req.query && typeof req.query === 'object') {
      req.query = this.sanitizeObject(req.query);
    }
    
    if (req.params && typeof req.params === 'object') {
      req.params = this.sanitizeObject(req.params);
    }
    
    next();
  }

  /**
   * Recursively sanitize object
   */
  sanitizeObject(obj) {
    if (typeof obj !== 'object' || obj === null) {
      return obj;
    }
    
    if (Array.isArray(obj)) {
      return obj.map(item => this.sanitizeObject(item));
    }
    
    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string') {
        sanitized[key] = this.sanitizers.string(value);
      } else if (typeof value === 'number') {
        sanitized[key] = this.sanitizers.number(value);
      } else if (typeof value === 'boolean') {
        sanitized[key] = this.sanitizers.boolean(value);
      } else if (Array.isArray(value)) {
        sanitized[key] = this.sanitizers.array(value);
      } else if (typeof value === 'object') {
        sanitized[key] = this.sanitizeObject(value);
      } else {
        sanitized[key] = value;
      }
    }
    
    return sanitized;
  }

  /**
   * Middleware composition helper
   */
  createValidationChain(...rules) {
    return [
      this.sanitizeRequestBody.bind(this),
      ...rules,
      this.validateRequest.bind(this)
    ];
  }
}

module.exports = new InputValidationMiddleware();