const bcrypt = require('bcryptjs');
const { logger } = require('@librechat/data-schemas');

/**
 * Enhanced password utilities for debugging and fixing password issues
 */

class PasswordUtils {
  /**
   * Test if a password matches a hash
   */
  static async testPassword(password, hash) {
    try {
      return await bcrypt.compare(password, hash);
    } catch (error) {
      logger.error('Password comparison error:', error);
      return false;
    }
  }

  /**
   * Check if a string is a valid bcrypt hash
   */
  static isValidBcryptHash(hash) {
    return typeof hash === 'string' && 
           (hash.startsWith('$2a$') || hash.startsWith('$2b$')) && 
           hash.length === 60;
  }

  /**
   * Hash a password with proper error handling
   */
  static async hashPassword(password) {
    try {
      if (!password || password.length < 8) {
        throw new Error('Password must be at least 8 characters');
      }
      
      const saltRounds = parseInt(process.env.BCRYPT_ROUNDS) || 12;
      return await bcrypt.hash(password, saltRounds);
    } catch (error) {
      logger.error('Password hashing error:', error);
      throw error;
    }
  }

  /**
   * Generate a secure random password
   */
  static generateSecurePassword(length = 16) {
    const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
    let password = '';
    
    // Ensure at least one of each: lowercase, uppercase, number, special
    password += 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)];
    password += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(Math.random() * 26)];
    password += '0123456789'[Math.floor(Math.random() * 10)];
    password += '!@#$%^&*'[Math.floor(Math.random() * 8)];
    
    // Fill the rest randomly
    for (let i = password.length; i < length; i++) {
      password += charset[Math.floor(Math.random() * charset.length)];
    }
    
    // Shuffle the password
    return password.split('').sort(() => Math.random() - 0.5).join('');
  }

  /**
   * Validate password strength
   */
  static validatePasswordStrength(password) {
    const issues = [];
    
    if (password.length < 8) {
      issues.push('Password must be at least 8 characters');
    }
    
    if (!/[a-z]/.test(password)) {
      issues.push('Password must contain at least one lowercase letter');
    }
    
    if (!/[A-Z]/.test(password)) {
      issues.push('Password must contain at least one uppercase letter');
    }
    
    if (!/[0-9]/.test(password)) {
      issues.push('Password must contain at least one number');
    }
    
    if (!/[!@#$%^&*]/.test(password)) {
      issues.push('Password must contain at least one special character (!@#$%^&*)');
    }
    
    return {
      isValid: issues.length === 0,
      issues
    };
  }
}

module.exports = PasswordUtils;