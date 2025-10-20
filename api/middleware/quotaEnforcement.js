const { CompanyHelpers } = require('~/models/company');
const logger = require('~/config/winston');

/**
 * Middleware to enforce quota limits BEFORE processing AI requests
 *
 * This middleware checks if a user has sufficient quota (daily/monthly limits)
 * before allowing an AI request to proceed. If the user has exceeded their limits,
 * the request is blocked with a 429 status code.
 *
 * IMPORTANT: This must be placed BEFORE universityTracking middleware and
 * BEFORE the actual AI request processing to prevent over-limit requests.
 *
 * Flow:
 * 1. Check if this is an AI route that needs quota enforcement
 * 2. Extract user, model, and estimated tokens from request
 * 3. Call CompanyHelpers.canUserMakeRequest() to check quota
 * 4. If allowed: continue to next middleware
 * 5. If blocked: return 429 error with helpful message
 */
const enforceQuotaLimits = async (req, res, next) => {
  try {
    // Skip if not an AI route
    if (!isAIRoute(req.path)) {
      return next();
    }

    // Skip if no authenticated user (will be caught by auth middleware)
    if (!req.user || !req.user.id) {
      return next();
    }

    // Extract request details
    const userId = req.user.id;
    const model = extractModelFromRequest(req);
    const estimatedTokens = estimateTokensFromRequest(req);

    logger.debug('[QuotaEnforcement] Checking quota', {
      userId,
      model,
      estimatedTokens,
      path: req.path
    });

    // THE CRITICAL CHECK - Does user have quota?
    const quotaCheck = await CompanyHelpers.canUserMakeRequest(
      userId,
      model,
      estimatedTokens
    );

    // BLOCK if quota exceeded
    if (!quotaCheck.allowed) {
      logger.warn('[QuotaEnforcement] Request blocked - quota exceeded', {
        userId,
        reason: quotaCheck.reason,
        model,
        estimatedTokens,
        path: req.path
      });

      return res.status(429).json({
        error: 'Quota Exceeded',
        message: getErrorMessage(quotaCheck.reason),
        reason: quotaCheck.reason,
        retryAfter: getRetryAfter(quotaCheck.reason),
        helpUrl: '/company/usage'
      });
    }

    // ALLOW if within limits
    logger.debug('[QuotaEnforcement] Request allowed - within quota', {
      userId,
      model,
      estimatedTokens
    });

    next();

  } catch (error) {
    // Log error but fail open (allow request) to prevent blocking on system errors
    logger.error('[QuotaEnforcement] Error checking quota - allowing request', {
      error: error.message,
      stack: error.stack,
      userId: req.user?.id,
      path: req.path
    });

    // Don't block user due to system error
    next();
  }
};

/**
 * Check if the current route is an AI endpoint that needs quota enforcement
 * @param {string} path - Request path
 * @returns {boolean} - True if this is an AI route
 */
function isAIRoute(path) {
  const aiRoutePatterns = [
    '/api/ask/',
    '/api/edit/',
    '/api/agents/chat',
    '/api/assistants/chat',
    '/api/assistants/v1/chat',
    '/api/assistants/v2/chat'
  ];

  return aiRoutePatterns.some(pattern => path.includes(pattern));
}

/**
 * Extract the AI model from the request body
 * @param {Object} req - Express request object
 * @returns {string} - Model name or default
 */
function extractModelFromRequest(req) {
  // Check various possible locations for model specification
  if (req.body?.model) {
    return req.body.model;
  }

  if (req.body?.endpointOption?.model) {
    return req.body.endpointOption.model;
  }

  if (req.body?.modelOptions?.model) {
    return req.body.modelOptions.model;
  }

  // Default to a common model if not specified
  return 'gpt-3.5-turbo';
}

/**
 * Estimate token count from request content
 * Uses rough approximation: 1 token ≈ 4 characters
 * Adds buffer for completion tokens
 *
 * @param {Object} req - Express request object
 * @returns {number} - Estimated token count
 */
function estimateTokensFromRequest(req) {
  let text = '';

  // Extract text from various request formats

  // Format 1: Direct text field
  if (typeof req.body?.text === 'string') {
    text = req.body.text;
  }

  // Format 2: Messages array (chat format)
  else if (Array.isArray(req.body?.messages)) {
    text = req.body.messages
      .map(msg => {
        if (typeof msg.content === 'string') {
          return msg.content;
        }
        if (Array.isArray(msg.content)) {
          return msg.content
            .filter(part => part.type === 'text')
            .map(part => part.text || '')
            .join(' ');
        }
        return '';
      })
      .join(' ');
  }

  // Format 3: Direct prompt field
  else if (typeof req.body?.prompt === 'string') {
    text = req.body.prompt;
  }

  // Format 4: Conversation context
  else if (req.body?.context) {
    text = JSON.stringify(req.body.context);
  }

  // Calculate tokens: ~1 token per 4 characters
  const promptTokens = Math.ceil(text.length / 4);

  // Add buffer for completion (estimate 2x prompt tokens or minimum 1000)
  const completionBuffer = Math.max(promptTokens * 2, 1000);

  const totalEstimate = promptTokens + completionBuffer;

  logger.debug('[QuotaEnforcement] Token estimation', {
    textLength: text.length,
    promptTokens,
    completionBuffer,
    totalEstimate
  });

  return totalEstimate;
}

/**
 * Get user-friendly error message for quota limit reason
 * @param {string} reason - Quota check failure reason
 * @returns {string} - User-friendly error message
 */
function getErrorMessage(reason) {
  const messages = {
    'daily_requests_exceeded':
      'You have reached your daily request limit. Your limit will reset at midnight.',

    'daily_tokens_exceeded':
      'You have reached your daily token limit. Your limit will reset at midnight.',

    'monthly_premium_quota_exceeded':
      'You have exceeded your monthly premium model budget. Please contact your administrator to increase your quota.',

    'monthly_token_quota_exceeded':
      'You have exceeded your monthly token quota. Please contact your administrator to increase your quota.',

    'quota_not_found':
      'Your account quota is not configured. Please contact your administrator.',

    'business_unit_budget_exceeded':
      'Your business unit has exceeded its monthly budget. Please contact your administrator.',

    'department_budget_exceeded':
      'Your department has exceeded its monthly budget. Please contact your administrator.'
  };

  return messages[reason] || 'Request cannot be processed due to quota limits. Please contact your administrator.';
}

/**
 * Calculate retry-after time in seconds
 * For daily limits, returns seconds until midnight
 * For monthly limits, returns null (no automatic retry)
 *
 * @param {string} reason - Quota check failure reason
 * @returns {number|null} - Seconds until retry, or null
 */
function getRetryAfter(reason) {
  // For daily limits, calculate seconds until midnight
  if (reason === 'daily_requests_exceeded' || reason === 'daily_tokens_exceeded') {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    return Math.floor((midnight - now) / 1000);
  }

  // For monthly/budget limits, no automatic retry
  return null;
}

module.exports = {
  enforceQuotaLimits,
  // Export for testing
  isAIRoute,
  extractModelFromRequest,
  estimateTokensFromRequest,
  getErrorMessage,
  getRetryAfter
};
