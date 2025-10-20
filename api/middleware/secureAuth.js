const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const { logger } = require('@librechat/data-schemas');

// Enhanced rate limiting for ExtensionLabs admin routes
const ExtensionLabsRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Rate limit exceeded',
    code: 'RATE_LIMIT_EXCEEDED',
    retryAfter: 900
  },
  handler: (req, res) => {
    logger.warn('ExtensionLabs admin rate limit exceeded:', {
      ip: req.ip,
      userId: req.user?.id,
      path: req.path,
      userAgent: req.get('User-Agent')
    });

    res.status(429).json({
      success: false,
      error: 'Rate limit exceeded',
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfter: Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000)
    });
  },
  skip: (req) => {
    // Skip rate limiting for trusted IPs (if configured)
    const trustedIps = process.env.TRUSTED_IPS?.split(',') || [];
    return trustedIps.includes(req.ip);
  }
});

// Stricter rate limit for sensitive operations
const sensitiveOperationLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // Very limited for budget/quota changes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many sensitive operations',
    code: 'SENSITIVE_OPERATION_LIMIT'
  },
  handler: (req, res) => {
    logger.warn('Sensitive operation limit exceeded:', {
      ip: req.ip,
      userId: req.user?.id,
      path: req.path,
      operation: 'budget_or_quota_change'
    });

    res.status(429).json({
      success: false,
      error: 'Too many sensitive operations. Please wait before trying again.',
      code: 'SENSITIVE_OPERATION_LIMIT'
    });
  }
});

// JWT validation with enhanced security
const enhancedJwtValidation = async (req, res, next) => {
  try {
    const token = req.cookies.authToken || req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
        code: 'NO_TOKEN'
      });
    }

    const jwt = require('jsonwebtoken');
    const { User } = require('~/models');

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
      maxAge: '24h',
      clockTolerance: 60 // 60 seconds tolerance
    });

    // Check if user still exists and has admin privileges
    const user = await User.findById(decoded.id)
      .select('+role +isExtensionLabsAdmin +lastLoginAt +password +refreshToken')
      .lean();

    if (!user) {
      logger.warn('JWT token for non-existent user:', { decoded });
      return res.status(401).json({
        success: false,
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    // Check if user is disabled
    if (user.isEnabled === false) {
      logger.warn('Access attempt by disabled user:', { userId: user.id, email: user.email });
      return res.status(403).json({
        success: false,
        error: 'Account disabled',
        code: 'ACCOUNT_DISABLED'
      });
    }

    // Verify admin role
    if (!['ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
      logger.warn('Unauthorized admin access attempt:', {
        userId: user.id,
        email: user.email,
        role: user.role,
        path: req.path
      });
      return res.status(403).json({
        success: false,
        error: 'Insufficient privileges',
        code: 'INSUFFICIENT_PRIVILEGES'
      });
    }

    // Check for suspicious activity patterns
    const suspiciousActivity = await detectSuspiciousActivity(user.id, req.ip);
    if (suspiciousActivity) {
      logger.warn('Suspicious activity detected:', {
        userId: user.id,
        email: user.email,
        ip: req.ip,
        activity: suspiciousActivity
      });

      return res.status(403).json({
        success: false,
        error: 'Account temporarily locked due to suspicious activity',
        code: 'ACCOUNT_LOCKED'
      });
    }

    // Check for session freshness (optional)
    if (process.env.ENFORCE_SESSION_FRESHNESS === 'true') {
      const sessionAge = Date.now() - (user.lastLoginAt?.getTime() || 0);
      const maxSessionAge = 8 * 60 * 60 * 1000; // 8 hours

      if (sessionAge > maxSessionAge) {
        logger.info('Session expired, requiring re-authentication:', {
          userId: user.id,
          sessionAge,
          maxSessionAge
        });

        return res.status(401).json({
          success: false,
          error: 'Session expired. Please log in again.',
          code: 'SESSION_EXPIRED'
        });
      }
    }

    // Attach user to request
    req.user = {
      ...user,
      id: user._id.toString(),
      sessionId: decoded.sessionId || 'unknown'
    };

    // Log successful authentication for sensitive routes
    if (req.path.includes('/admin/') || req.path.includes('/budget') || req.path.includes('/quota')) {
      logger.info('Admin access granted:', {
        userId: user.id,
        email: user.email,
        role: user.role,
        path: req.path,
        method: req.method,
        ip: req.ip
      });
    }

    next();

  } catch (error) {
    let statusCode = 500;
    let errorCode = 'AUTH_ERROR';

    if (error.name === 'TokenExpiredError') {
      statusCode = 401;
      errorCode = 'TOKEN_EXPIRED';
      logger.info('Expired token attempt:', { error: error.message });
    } else if (error.name === 'JsonWebTokenError') {
      statusCode = 401;
      errorCode = 'INVALID_TOKEN';
      logger.warn('Invalid token attempt:', { error: error.message });
    } else if (error.name === 'NotBeforeError') {
      statusCode = 401;
      errorCode = 'TOKEN_NOT_ACTIVE';
      logger.warn('Token not yet active:', { error: error.message });
    } else {
      logger.error('Authentication error:', error);
    }

    res.status(statusCode).json({
      success: false,
      error: 'Authentication failed',
      code: errorCode,
      ...(process.env.NODE_ENV === 'development' && { debug: error.message })
    });
  }
};

// Suspicious activity detection
async function detectSuspiciousActivity(userId, ipAddress) {
  try {
    const redis = require('redis');
    const client = redis.createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379'
    });

    await client.connect();

    const suspiciousKey = `suspicious:${userId}`;
    const ipKey = `ip_attempts:${ipAddress}`;

    const [userAttempts, ipAttempts] = await Promise.all([
      client.incr(suspiciousKey),
      client.incr(ipKey)
    ]);

    // Set expiration for keys
    if (userAttempts === 1) {
      await client.expire(suspiciousKey, 3600); // 1 hour
    }
    if (ipAttempts === 1) {
      await client.expire(ipKey, 3600); // 1 hour
    }

    await client.disconnect();

    // More than 20 requests per hour from a user or 50 from an IP is suspicious
    return userAttempts > 20 || ipAttempts > 50;

  } catch (error) {
    logger.warn('Suspicious activity detection failed:', error);
    return false;
  }
}

// Request size limiting middleware
const requestSizeLimit = (req, res, next) => {
  const contentLength = parseInt(req.headers['content-length'] || '0', 10);
  const maxSize = 1024 * 1024; // 1MB

  if (contentLength > maxSize) {
    logger.warn('Request too large:', {
      ip: req.ip,
      userId: req.user?.id,
      path: req.path,
      size: contentLength,
      maxSize
    });

    return res.status(413).json({
      success: false,
      error: 'Request too large',
      code: 'REQUEST_TOO_LARGE'
    });
  }

  next();
};

// Input sanitization middleware
const inputSanitization = [
  mongoSanitize({
    replaceWith: '_',
    onSanitize: ({ req, key }) => {
      logger.warn('Sanitized malicious input:', {
        ip: req.ip,
        userId: req.user?.id,
        path: req.path,
        field: key
      });
    }
  }),
];

// Content Security Policy headers
const cspHeaders = helmet.contentSecurityPolicy({
  directives: {
    defaultSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    scriptSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", "data:", "https:"],
    fontSrc: ["'self'", "data:"],
    connectSrc: ["'self'", "wss:", "ws:"],
    frameSrc: ["'none'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"]
  },
  reportOnly: false
});

// Security headers configuration
const securityHeaders = helmet({
  contentSecurityPolicy: false, // We'll use our own CSP
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  xssFilter: true,
  noSniff: true,
  frameguard: { action: 'deny' },
  hidePoweredBy: true,
  ieNoOpen: true
});

// Apply security middleware to ExtensionLabs routes
const ExtensionLabsSecurityMiddleware = [
  securityHeaders,
  cspHeaders,
  requestSizeLimit,
  ...inputSanitization,
  ExtensionLabsRateLimit,
  enhancedJwtValidation
];

// Apply stricter limits to sensitive operations
const sensitiveOperationSecurity = [
  sensitiveOperationLimit,
  enhancedJwtValidation
];

module.exports = {
  ExtensionLabsSecurityMiddleware,
  sensitiveOperationSecurity,
  ExtensionLabsRateLimit,
  enhancedJwtValidation,
  detectSuspiciousActivity
};