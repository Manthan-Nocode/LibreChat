// Rate Limiting Middleware
// Updated for express-rate-limit v8.x compatibility - Fixed resetTime issue

const rateLimit = require('express-rate-limit');

// Helper function to create rate limiters with v8.x compatible configuration
const createRateLimiter = (options) => {
  return rateLimit({
    windowMs: options.windowMs,
    max: options.max,
    message: options.message,
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
    skipSuccessfulRequests: false,
    skipFailedRequests: false,
    // Fix for resetTime.getTime error - ensure proper date handling
    validate: {
      trustProxy: false
    },
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        message: options.message || 'Too many requests, please try again later.',
        error_code: 'RATE_LIMIT_EXCEEDED'
      });
    }
  });
};

const rateLimiters = {
  api: createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100000, // Extremely high limit for development
    message: 'Too many API requests, please try again later.'
  }),
  
  auth: createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 1000, // Much higher limit for development
    message: 'Too many authentication attempts, please try again later.'
  }),
  
  search: createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 1000, // Much higher limit for development
    message: 'Too many search requests, please try again later.'
  }),
  
  file: createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 50000, // Extremely high limit for development
    message: 'Too many file requests, please try again later.'
  }),
  
  chat: createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10000, // Much higher limit for development
    message: 'Too many chat requests, please try again later.'
  }),
  
  quota: createRateLimiter({
    windowMs: 60 * 1000, // 1 minute
    max: 60000, // Extremely high limit for development
    message: 'Too many quota checks, please try again later.'
  }),
  
  concurrent: createRateLimiter({
    windowMs: 60 * 1000, // 1 minute
    max: 10000, // Extremely high limit for development
    message: 'Too many concurrent requests, please try again later.'
  })
};

module.exports = { rateLimiters };