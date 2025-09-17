const databaseValidationService = require('../services/DatabaseValidationService');
const { logger } = require('~/config');

/**
 * Database Validation Middleware
 * Provides comprehensive validation for all database operations
 */

/**
 * Validate user quota data
 */
const validateUserQuota = (isUpdate = false) => {
  return async (req, res, next) => {
    try {
      const validation = await databaseValidationService.validateUserQuota(req.body, isUpdate);
      
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: validation.errors
        });
      }
      
      next();
    } catch (error) {
      logger.error('User quota validation error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Validate budget data
 */
const validateBudget = (isUpdate = false) => {
  return async (req, res, next) => {
    try {
      const validation = await databaseValidationService.validateBudget(req.body, isUpdate);
      
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: validation.errors
        });
      }
      
      next();
    } catch (error) {
      logger.error('Budget validation error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Validate department data
 */
const validateDepartment = (isUpdate = false) => {
  return async (req, res, next) => {
    try {
      const validation = await databaseValidationService.validateDepartment(req.body, isUpdate);
      
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: validation.errors
        });
      }
      
      next();
    } catch (error) {
      logger.error('Department validation error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Validate usage data
 */
const validateUsage = () => {
  return async (req, res, next) => {
    try {
      const validation = await databaseValidationService.validateUsage(req.body);
      
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: validation.errors
        });
      }
      
      next();
    } catch (error) {
      logger.error('Usage validation error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Validate bulk operations
 */
const validateBulkOperation = (operationType) => {
  return async (req, res, next) => {
    try {
      const validation = await databaseValidationService.validateBulkOperation(operationType, req.body);
      
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          message: 'Bulk validation failed',
          errors: validation.errors
        });
      }
      
      next();
    } catch (error) {
      logger.error('Bulk operation validation error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Validate query parameters
 */
const validateQueryParams = (schema) => {
  return (req, res, next) => {
    try {
      const { error } = schema.validate(req.query);
      
      if (error) {
        return res.status(400).json({
          success: false,
          message: 'Invalid query parameters',
          errors: error.details.map(detail => detail.message)
        });
      }
      
      next();
    } catch (err) {
      logger.error('Query validation error:', err);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Validate request body against schema
 */
const validateRequestBody = (schema) => {
  return (req, res, next) => {
    try {
      const { error } = schema.validate(req.body);
      
      if (error) {
        return res.status(400).json({
          success: false,
          message: 'Invalid request body',
          errors: error.details.map(detail => detail.message)
        });
      }
      
      next();
    } catch (err) {
      logger.error('Request body validation error:', err);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Sanitize request body
 */
const sanitizeRequestBody = (allowedFields) => {
  return (req, res, next) => {
    try {
      const sanitized = {};
      
      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          sanitized[field] = req.body[field];
        }
      }
      
      req.body = sanitized;
      next();
    } catch (err) {
      logger.error('Request sanitization error:', err);
      res.status(500).json({
        success: false,
        message: 'Internal sanitization error'
      });
    }
  };
};

/**
 * Validate pagination parameters
 */
const validatePagination = () => {
  return (req, res, next) => {
    try {
      const { page, limit } = req.query;
      
      if (page !== undefined) {
        const pageNum = parseInt(page);
        if (isNaN(pageNum) || pageNum < 1) {
          return res.status(400).json({
            success: false,
            message: 'Page must be a positive integer'
          });
        }
        req.query.page = pageNum;
      }
      
      if (limit !== undefined) {
        const limitNum = parseInt(limit);
        if (isNaN(limitNum) || limitNum < 1 || limitNum > 1000) {
          return res.status(400).json({
            success: false,
            message: 'Limit must be between 1 and 1000'
          });
        }
        req.query.limit = limitNum;
      }
      
      next();
    } catch (err) {
      logger.error('Pagination validation error:', err);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Validate date range parameters
 */
const validateDateRange = () => {
  return (req, res, next) => {
    try {
      const { startDate, endDate } = req.query;
      
      if (startDate) {
        const start = new Date(startDate);
        if (isNaN(start.getTime())) {
          return res.status(400).json({
            success: false,
            message: 'Invalid start date format'
          });
        }
        req.query.startDate = start;
      }
      
      if (endDate) {
        const end = new Date(endDate);
        if (isNaN(end.getTime())) {
          return res.status(400).json({
            success: false,
            message: 'Invalid end date format'
          });
        }
        req.query.endDate = end;
      }
      
      if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
        return res.status(400).json({
          success: false,
          message: 'Start date must be before end date'
        });
      }
      
      next();
    } catch (err) {
      logger.error('Date range validation error:', err);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Validate sort parameters
 */
const validateSort = (allowedFields) => {
  return (req, res, next) => {
    try {
      const { sortBy, sortOrder } = req.query;
      
      if (sortBy) {
        if (!allowedFields.includes(sortBy)) {
          return res.status(400).json({
            success: false,
            message: `Invalid sort field. Allowed fields: ${allowedFields.join(', ')}`
          });
        }
      }
      
      if (sortOrder) {
        const validOrders = ['asc', 'desc', 'ascending', 'descending'];
        if (!validOrders.includes(sortOrder.toLowerCase())) {
          return res.status(400).json({
            success: false,
            message: 'Sort order must be asc, desc, ascending, or descending'
          });
        }
      }
      
      next();
    } catch (err) {
      logger.error('Sort validation error:', err);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Validate ID parameter
 */
const validateId = (paramName = 'id') => {
  return (req, res, next) => {
    try {
      const id = req.params[paramName];
      
      if (!id) {
        return res.status(400).json({
          success: false,
          message: `${paramName} is required`
        });
      }
      
      // Basic MongoDB ObjectId validation
      if (!/^[0-9a-fA-F]{24}$/.test(id)) {
        return res.status(400).json({
          success: false,
          message: `Invalid ${paramName} format`
        });
      }
      
      next();
    } catch (err) {
      logger.error('ID validation error:', err);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Validate email parameter
 */
const validateEmail = (paramName = 'email') => {
  return (req, res, next) => {
    try {
      const email = req.params[paramName] || req.body[paramName];
      
      if (!email) {
        return res.status(400).json({
          success: false,
          message: `${paramName} is required`
        });
      }
      
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({
          success: false,
          message: `Invalid ${paramName} format`
        });
      }
      
      next();
    } catch (err) {
      logger.error('Email validation error:', err);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Validate enum parameter
 */
const validateEnum = (paramName, allowedValues, isParam = true) => {
  return (req, res, next) => {
    try {
      const value = isParam ? req.params[paramName] : req.body[paramName];
      
      if (value && !allowedValues.includes(value)) {
        return res.status(400).json({
          success: false,
          message: `Invalid ${paramName}. Allowed values: ${allowedValues.join(', ')}`
        });
      }
      
      next();
    } catch (err) {
      logger.error('Enum validation error:', err);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

/**
 * Validate numeric range
 */
const validateRange = (paramName, min, max, isParam = true) => {
  return (req, res, next) => {
    try {
      const value = isParam ? req.params[paramName] : req.body[paramName];
      
      if (value !== undefined) {
        const numValue = parseFloat(value);
        
        if (isNaN(numValue)) {
          return res.status(400).json({
            success: false,
            message: `${paramName} must be a number`
          });
        }
        
        if (numValue < min || numValue > max) {
          return res.status(400).json({
            success: false,
            message: `${paramName} must be between ${min} and ${max}`
          });
        }
      }
      
      next();
    } catch (err) {
      logger.error('Range validation error:', err);
      res.status(500).json({
        success: false,
        message: 'Internal validation error'
      });
    }
  };
};

module.exports = {
  validateUserQuota,
  validateBudget,
  validateDepartment,
  validateUsage,
  validateBulkOperation,
  validateQueryParams,
  validateRequestBody,
  sanitizeRequestBody,
  validatePagination,
  validateDateRange,
  validateSort,
  validateId,
  validateEmail,
  validateEnum,
  validateRange
};