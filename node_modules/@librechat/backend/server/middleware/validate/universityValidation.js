const { body, param, query, validationResult } = require('express-validator');
const { SystemRoles } = require('librechat-data-provider');

/**
 * Middleware to handle validation errors
 * Returns 400 with detailed validation errors
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(err => ({
        field: err.path,
        message: err.msg,
        value: err.value
      }))
    });
  }
  next();
};

/**
 * Validation rules for university user search/listing
 */
const validateGetUsers = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer')
    .toInt(),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 1000 })
    .withMessage('Limit must be between 1 and 1000')
    .toInt(),

  query('search')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Search term must not exceed 100 characters'),

  query('department')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Department name must be 1-100 characters'),

  query('role')
    .optional()
    .isIn(Object.values(SystemRoles))
    .withMessage(`Role must be one of: ${Object.values(SystemRoles).join(', ')}`),

  query('status')
    .optional()
    .isIn(['active', 'inactive', 'all'])
    .withMessage('Status must be active, inactive, or all'),

  handleValidationErrors
];

/**
 * Validation rules for updating a user
 */
const validateUpdateUser = [
  param('userId')
    .isMongoId()
    .withMessage('Invalid user ID format'),

  body('email')
    .optional()
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email address required'),

  body('role')
    .optional()
    .isIn(Object.values(SystemRoles))
    .withMessage(`Role must be one of: ${Object.values(SystemRoles).join(', ')}`),

  body('department')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Department name must be 1-100 characters'),

  body('name')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Name must be 1-200 characters'),

  body('monthlyLimit')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Monthly limit must be a positive number')
    .toFloat(),

  handleValidationErrors
];

/**
 * Validation rules for updating user status
 */
const validateToggleUserStatus = [
  param('userId')
    .isMongoId()
    .withMessage('Invalid user ID format'),

  body('isEnabled')
    .isBoolean()
    .withMessage('isEnabled must be a boolean value')
    .toBoolean(),

  handleValidationErrors
];

/**
 * Validation rules for bulk user operations
 */
const validateBulkUpdateUsers = [
  body('userIds')
    .isArray({ min: 1, max: 1000 })
    .withMessage('userIds must be an array with 1-1000 items'),

  body('userIds.*')
    .isMongoId()
    .withMessage('Each userId must be a valid MongoDB ObjectId'),

  body('action')
    .isIn(['enable', 'disable', 'delete', 'update'])
    .withMessage('Action must be: enable, disable, delete, or update'),

  body('data')
    .optional()
    .isObject()
    .withMessage('Data must be an object'),

  handleValidationErrors
];

/**
 * Validation rules for updating department budget
 */
const validateUpdateBudget = [
  param('departmentId')
    .isMongoId()
    .withMessage('Invalid department ID format'),

  body('monthlyLimit')
    .isFloat({ min: 0 })
    .withMessage('Monthly limit must be a positive number')
    .toFloat(),

  body('alertThreshold')
    .optional()
    .isFloat({ min: 0, max: 1 })
    .withMessage('Alert threshold must be between 0 and 1')
    .toFloat(),

  handleValidationErrors
];

/**
 * Validation rules for creating reports
 */
const validateCreateReport = [
  body('reportType')
    .isIn(['usage', 'costs', 'users', 'compliance', 'custom'])
    .withMessage('Report type must be: usage, costs, users, compliance, or custom'),

  body('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be a valid ISO 8601 date')
    .toDate(),

  body('endDate')
    .optional()
    .isISO8601()
    .withMessage('End date must be a valid ISO 8601 date')
    .toDate()
    .custom((endDate, { req }) => {
      if (req.body.startDate && endDate < req.body.startDate) {
        throw new Error('End date must be after start date');
      }
      return true;
    }),

  body('filters')
    .optional()
    .isObject()
    .withMessage('Filters must be an object'),

  body('format')
    .optional()
    .isIn(['pdf', 'csv', 'excel', 'json'])
    .withMessage('Format must be: pdf, csv, excel, or json'),

  handleValidationErrors
];

/**
 * Validation rules for updating settings
 */
const validateUpdateSettings = [
  body('emailNotifications')
    .optional()
    .isBoolean()
    .withMessage('emailNotifications must be a boolean')
    .toBoolean(),

  body('slackIntegration')
    .optional()
    .isBoolean()
    .withMessage('slackIntegration must be a boolean')
    .toBoolean(),

  body('autoRenewal')
    .optional()
    .isBoolean()
    .withMessage('autoRenewal must be a boolean')
    .toBoolean(),

  body('weeklyReports')
    .optional()
    .isBoolean()
    .withMessage('weeklyReports must be a boolean')
    .toBoolean(),

  body('alertThreshold')
    .optional()
    .isFloat({ min: 0, max: 1 })
    .withMessage('Alert threshold must be between 0 and 1')
    .toFloat(),

  handleValidationErrors
];

module.exports = {
  validateGetUsers,
  validateUpdateUser,
  validateToggleUserStatus,
  validateBulkUpdateUsers,
  validateUpdateBudget,
  validateCreateReport,
  validateUpdateSettings,
};
