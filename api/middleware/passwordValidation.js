const { body, validationResult } = require('express-validator');
const { PasswordUtils } = require('../utils/passwordUtils');

/**
 * Password validation middleware with strong security policies
 */
class PasswordValidationMiddleware {
  constructor() {
    this.passwordRules = [
      body('password')
        .isLength({ min: 12 })
        .withMessage('Password must be at least 12 characters long')
        .matches(/[a-z]/)
        .withMessage('Password must contain at least one lowercase letter')
        .matches(/[A-Z]/)
        .withMessage('Password must contain at least one uppercase letter')
        .matches(/[0-9]/)
        .withMessage('Password must contain at least one number')
        .matches(/[!@#$%^&*(),.?":{}|<>]/)
        .withMessage('Password must contain at least one special character')
        .not()
        .matches(/password/i)
        .withMessage('Password cannot contain the word "password"')
        .not()
        .matches(/123456/)
        .withMessage('Password cannot contain common sequences')
        .custom((value) => {
          // Check for repeated characters
          if (/(.)\1{2,}/.test(value)) {
            throw new Error('Password cannot contain repeated characters');
          }
          return true;
        })
        .custom((value) => {
          // Check for common passwords
          const commonPasswords = [
            'qwerty', 'abc123', 'password123', 'admin123', 'letmein',
            'welcome', 'monkey', 'dragon', 'master', 'hello'
          ];
          if (commonPasswords.some(common => value.toLowerCase().includes(common))) {
            throw new Error('Password is too common');
          }
          return true;
        }),
      
      body('confirmPassword')
        .custom((value, { req }) => {
          if (value !== req.body.password) {
            throw new Error('Passwords do not match');
          }
          return true;
        })
    ];
  }

  /**
   * Validate password strength
   */
  validatePassword(req, res, next) {
    const errors = validationResult(req);
    
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Password validation failed',
        errors: errors.array(),
        securityScore: this.calculatePasswordScore(req.body.password)
      });
    }
    
    next();
  }

  /**
   * Calculate password strength score (0-100)
   */
  calculatePasswordScore(password) {
    let score = 0;
    
    // Length bonus
    if (password.length >= 12) score += 20;
    if (password.length >= 16) score += 10;
    
    // Character variety bonus
    if (/[a-z]/.test(password)) score += 10;
    if (/[A-Z]/.test(password)) score += 10;
    if (/[0-9]/.test(password)) score += 10;
    if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) score += 15;
    
    // Complexity bonus
    if (password.length >= 20) score += 10;
    if (!/(.)\1{2,}/.test(password)) score += 10;
    if (!/(password|123|qwerty|admin)/i.test(password)) score += 15;
    
    return Math.min(score, 100);
  }

  /**
   * Middleware for password change operations
   */
  passwordChangeRules() {
    return [
      ...this.passwordRules,
      body('currentPassword')
        .notEmpty()
        .withMessage('Current password is required')
    ];
  }

  /**
   * Middleware for user registration
   */
  registrationRules() {
    return [
      ...this.passwordRules,
      body('email')
        .isEmail()
        .withMessage('Valid email address is required')
        .normalizeEmail(),
      body('name')
        .isLength({ min: 2, max: 50 })
        .withMessage('Name must be between 2 and 50 characters')
        .matches(/^[a-zA-Z\s'-]+$/)
        .withMessage('Name can only contain letters, spaces, hyphens, and apostrophes')
    ];
  }

  /**
   * Check if password needs to be changed (for expired passwords)
   */
  isPasswordExpired(lastChanged, maxAgeDays = 90) {
    if (!lastChanged) return true;
    
    const expiryDate = new Date(lastChanged);
    expiryDate.setDate(expiryDate.getDate() + maxAgeDays);
    
    return new Date() > expiryDate;
  }

  /**
   * Generate password policy requirements for frontend
   */
  getPasswordRequirements() {
    return {
      minLength: 12,
      maxLength: 128,
      requireUppercase: true,
      requireLowercase: true,
      requireNumbers: true,
      requireSpecialChars: true,
      forbidCommonPasswords: true,
      forbidRepeatedChars: true,
      forbidPersonalInfo: true,
      expiryDays: 90,
      preventReuse: 5,
      strengthScoreMinimum: 60
    };
  }
}

module.exports = new PasswordValidationMiddleware();