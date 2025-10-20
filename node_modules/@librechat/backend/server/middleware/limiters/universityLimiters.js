const rateLimit = require('express-rate-limit');
const { ViolationTypes } = require('librechat-data-provider');
const { limiterCache } = require('~/cache/cacheFactory');
const { logViolation } = require('~/cache');

/**
 * Creates rate limiters for university admin routes
 * Two-tier approach: IP-based and user-based limiting
 */
const createUniversityLimiters = () => {
  // IP-based limiter - stricter limits for unauthenticated requests
  const {
    UNIVERSITY_IP_WINDOW = 15,
    UNIVERSITY_IP_MAX = 100,
    UNIVERSITY_IP_VIOLATION_SCORE: ipScore,
  } = process.env;

  const ipWindowMs = UNIVERSITY_IP_WINDOW * 60 * 1000;
  const ipMax = parseInt(UNIVERSITY_IP_MAX, 10);
  const ipWindowInMinutes = ipWindowMs / 60000;

  const ipHandler = async (req, res) => {
    const type = ViolationTypes.UNIVERSITY_ADMIN;
    const errorMessage = {
      type,
      max: ipMax,
      windowInMinutes: ipWindowInMinutes,
      message: 'Too many university admin requests. Please try again later.',
    };

    await logViolation(req, res, type, errorMessage, ipScore);
    return res.status(429).json({
      error: 'Too many university admin requests. Please try again later.',
    });
  };

  const ipLimiterOptions = {
    windowMs: ipWindowMs,
    max: ipMax,
    handler: ipHandler,
    keyGenerator: (req) => req.ip,
    skip: (req) => req.user?.role === 'SUPER_ADMIN', // Super admins bypass IP limits
    standardHeaders: true,
    legacyHeaders: false,
    store: limiterCache('university_ip_limiter'),
  };

  // User-based limiter - higher limits for authenticated users
  const {
    UNIVERSITY_USER_WINDOW = 15,
    UNIVERSITY_USER_MAX = 200,
    UNIVERSITY_USER_VIOLATION_SCORE: userScore,
  } = process.env;

  const userWindowMs = UNIVERSITY_USER_WINDOW * 60 * 1000;
  const userMax = parseInt(UNIVERSITY_USER_MAX, 10);
  const userWindowInMinutes = userWindowMs / 60000;

  const userHandler = async (req, res) => {
    const type = ViolationTypes.UNIVERSITY_ADMIN;
    const errorMessage = {
      type,
      max: userMax,
      windowInMinutes: userWindowInMinutes,
      message: 'Too many university admin requests. Please try again later.',
    };

    await logViolation(req, res, type, errorMessage, userScore);
    return res.status(429).json({
      error: 'Too many university admin requests. Please try again later.',
    });
  };

  const userLimiterOptions = {
    windowMs: userWindowMs,
    max: userMax,
    handler: userHandler,
    keyGenerator: (req) => req.user?.id || req.ip,
    skip: (req) => req.user?.role === 'SUPER_ADMIN', // Super admins bypass user limits
    standardHeaders: true,
    legacyHeaders: false,
    store: limiterCache('university_user_limiter'),
  };

  const universityIpLimiter = rateLimit(ipLimiterOptions);
  const universityUserLimiter = rateLimit(userLimiterOptions);

  return { universityIpLimiter, universityUserLimiter };
};

module.exports = createUniversityLimiters;
