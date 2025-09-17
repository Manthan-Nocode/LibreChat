const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { promisify } = require('util');
const logger = require('~/config/winston');

class UnifiedJWTService {
  constructor() {
    // JWT Configuration
    this.config = {
      algorithm: 'HS512', // Use HS512 for new tokens, but verify with both
      verifyAlgorithms: ['HS512', 'HS256'], // Support both algorithms for verification
      issuer: process.env.JWT_ISSUER || 'librechat',
      audience: process.env.JWT_AUDIENCE || 'librechat-users',
      accessTokenExpiry: process.env.JWT_ACCESS_EXPIRY || '4h', // Increased from 15m to 4h
      refreshTokenExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',
      adminTokenExpiry: process.env.JWT_ADMIN_EXPIRY || '8h', // Increased from 4h to 8h
      tokenVersion: '2.0'
    };

    // Secrets Management
    this.secrets = {
      access: this.getOrCreateSecret('JWT_SECRET'),
      refresh: this.getOrCreateSecret('JWT_REFRESH_SECRET'),
      admin: this.getOrCreateSecret('JWT_ADMIN_SECRET', this.secrets?.access),
      previous: process.env.JWT_SECRET_PREVIOUS
    };

    // Token type enumeration
    this.TokenTypes = {
      ACCESS: 'access',
      REFRESH: 'refresh',
      ADMIN: 'admin',
      SERVICE: 'service'
    };

    // Audit logger
    this.auditLog = this.createAuditLogger();
  }

  /**
   * Get or create a JWT secret with validation
   */
  getOrCreateSecret(envVar, fallback = null) {
    let secret = process.env[envVar] || fallback;
    
    if (!secret) {
      logger.error(`⚠️  WARNING: ${envVar} not found. Generating temporary secret.`);
      secret = crypto.randomBytes(64).toString('hex');
      process.env[envVar] = secret;
    }

    // Validate secret strength
    if (secret.length < 32) {
      throw new Error(`${envVar} must be at least 32 characters for security`);
    }

    return secret;
  }

  /**
   * Create audit logger for security events
   */
  createAuditLogger() {
    return {
      log: (event, details) => {
        const logEntry = {
          timestamp: new Date().toISOString(),
          event,
          ...details,
          serverInstance: process.env.INSTANCE_ID || 'default'
        };

        logger.info('[SECURITY AUDIT]', logEntry);
      }
    };
  }

  /**
   * Generate unified token with comprehensive claims
   */
  async generateToken(user, tokenType = this.TokenTypes.ACCESS, additionalClaims = {}) {
    try {
      // Validate user object
      if (!user || !user._id || !user.email) {
        throw new Error('Invalid user object for token generation');
      }

      // Build comprehensive token payload
      const payload = {
        // Standard JWT claims
        sub: user._id.toString(),
        iat: Math.floor(Date.now() / 1000),
        iss: this.config.issuer,
        aud: this.config.audience,
        
        // User identity
        userId: user._id.toString(),
        email: user.email,
        username: user.username || user.email.split('@')[0],
        
        // Role and permissions
        role: user.role || 'USER',
        isAdmin: ['ADMIN', 'SUPER_ADMIN'].includes(user.role),
        isSuperAdmin: user.role === 'SUPER_ADMIN',
        isUniversityAdmin: user.isUniversityAdmin || false,
        
        // Token metadata
        tokenType,
        tokenVersion: this.config.tokenVersion,
        sessionId: crypto.randomBytes(16).toString('hex'),
        
        // Additional claims
        ...additionalClaims
      };

      // Set expiration based on token type
      let expiry;
      switch (tokenType) {
        case this.TokenTypes.REFRESH:
          expiry = this.config.refreshTokenExpiry;
          break;
        case this.TokenTypes.ADMIN:
          expiry = this.config.adminTokenExpiry;
          break;
        case this.TokenTypes.SERVICE:
          expiry = '1h';
          break;
        default:
          expiry = this.config.accessTokenExpiry;
      }

      // Select appropriate secret
      const secret = tokenType === this.TokenTypes.ADMIN ? 
        this.secrets.admin : 
        (tokenType === this.TokenTypes.REFRESH ? this.secrets.refresh : this.secrets.access);

      // Generate token
      const token = jwt.sign(payload, secret, {
        algorithm: this.config.algorithm,
        expiresIn: expiry
      });

      // Audit log
      this.auditLog.log('TOKEN_GENERATED', {
        userId: user._id.toString(),
        tokenType,
        sessionId: payload.sessionId,
        role: user.role
      });

      return {
        token,
        payload,
        expiresIn: expiry,
        sessionId: payload.sessionId
      };
    } catch (error) {
      this.auditLog.log('TOKEN_GENERATION_FAILED', {
        error: error.message,
        userId: user?._id?.toString()
      });
      throw error;
    }
  }

  /**
   * Verify and decode token with comprehensive validation
   */
  async verifyToken(token, expectedType = null, options = {}) {
    try {
      if (!token) {
        throw new Error('No token provided');
      }

      // Remove Bearer prefix if present
      token = token.replace(/^Bearer\s+/i, '');

      // Try verification with current secret
      let decoded;
      let usedPreviousSecret = false;

      try {
        // Determine which secret to use based on token type hint
        const secret = this.selectSecretForVerification(token);
        
        // Try strict validation first (with issuer and audience)
        try {
          decoded = jwt.verify(token, secret, {
            algorithms: this.config.verifyAlgorithms,
            issuer: this.config.issuer,
            audience: this.config.audience,
            ...options
          });
        } catch (strictError) {
          // If strict validation fails, try lenient validation (without issuer and audience)
          if (strictError.name === 'JsonWebTokenError' && (
              strictError.message.includes('issuer') ||
              strictError.message.includes('audience'))) {
            decoded = jwt.verify(token, secret, {
              algorithms: this.config.verifyAlgorithms,
              ...options
            });
            this.auditLog.log('LENIENT_VALIDATION_USED', {
              reason: 'Missing issuer or audience claims',
              error: strictError.message
            });
          } else {
            throw strictError;
          }
        }
      } catch (error) {
        // Try with previous secret for rotation support
        if (this.secrets.previous && error.name === 'JsonWebTokenError') {
          try {
            // Try strict validation with previous secret
            try {
              decoded = jwt.verify(token, this.secrets.previous, {
                algorithms: this.config.verifyAlgorithms,
                issuer: this.config.issuer,
                audience: this.config.audience,
                ...options
              });
            } catch (previousStrictError) {
              // Try lenient validation with previous secret
              if (previousStrictError.name === 'JsonWebTokenError' && (
                  previousStrictError.message.includes('issuer') ||
                  previousStrictError.message.includes('audience'))) {
                decoded = jwt.verify(token, this.secrets.previous, {
                  algorithms: this.config.verifyAlgorithms,
                  ...options
                });
                this.auditLog.log('LENIENT_VALIDATION_USED', {
                  reason: 'Missing issuer or audience claims with previous secret',
                  error: previousStrictError.message
                });
              } else {
                throw previousStrictError;
              }
            }
            usedPreviousSecret = true;
          } catch (rotationError) {
            throw error; // Throw original error
          }
        } else {
          throw error;
        }
      }

      // Validate token type
      if (expectedType && decoded.tokenType !== expectedType) {
        throw new Error(`Invalid token type. Expected ${expectedType}, got ${decoded.tokenType}`);
      }

      // Validate token version for migration support
      if (decoded.tokenVersion !== this.config.tokenVersion) {
        this.auditLog.log('LEGACY_TOKEN_USED', {
          userId: decoded.userId,
          tokenVersion: decoded.tokenVersion
        });
      }

      // Check admin access for admin routes
      if (options.requireAdmin && !decoded.isAdmin) {
        throw new Error('Admin access required');
      }

      // Check university admin access
      if (options.requireUniversityAdmin && !decoded.isUniversityAdmin && decoded.role !== 'SUPER_ADMIN') {
        throw new Error('University admin access required');
      }

      // Refresh token if using old secret
      if (usedPreviousSecret) {
        this.auditLog.log('TOKEN_ROTATION_NEEDED', {
          userId: decoded.userId,
          sessionId: decoded.sessionId
        });
        decoded.needsRefresh = true;
      }

      return {
        valid: true,
        decoded,
        needsRefresh: decoded.needsRefresh || false,
        sessionId: decoded.sessionId
      };
    } catch (error) {
      this.auditLog.log('TOKEN_VERIFICATION_FAILED', {
        error: error.message,
        tokenPreview: token ? token.substring(0, 20) + '...' : 'null'
      });

      // Provide detailed error information
      const errorResponse = {
        valid: false,
        error: error.message,
        code: this.getErrorCode(error),
        details: {}
      };

      if (error.name === 'TokenExpiredError') {
        errorResponse.details.expiredAt = error.expiredAt;
        errorResponse.code = 'TOKEN_EXPIRED';
      } else if (error.name === 'JsonWebTokenError') {
        errorResponse.code = 'INVALID_TOKEN';
      }

      return errorResponse;
    }
  }

  /**
   * Select appropriate secret for verification
   */
  selectSecretForVerification(token) {
    // Decode without verification to check token type
    const unverified = jwt.decode(token);
    
    if (!unverified) {
      return this.secrets.access; // Default
    }

    switch (unverified.tokenType) {
      case this.TokenTypes.ADMIN:
        return this.secrets.admin;
      case this.TokenTypes.REFRESH:
        return this.secrets.refresh;
      default:
        return this.secrets.access;
    }
  }

  /**
   * Get error code from JWT error
   */
  getErrorCode(error) {
    if (!error || !error.name) {
      return 'UNKNOWN_ERROR';
    }

    const errorMap = {
      'TokenExpiredError': 'TOKEN_EXPIRED',
      'JsonWebTokenError': 'INVALID_TOKEN',
      'NotBeforeError': 'TOKEN_NOT_ACTIVE',
      'No token provided': 'NO_TOKEN',
      'Admin access required': 'INSUFFICIENT_PERMISSIONS',
      'University admin access required': 'UNIVERSITY_ADMIN_REQUIRED'
    };

    return errorMap[error.name] || errorMap[error.message] || 'UNKNOWN_ERROR';
  }
}

// Export singleton instance
module.exports = new UnifiedJWTService();