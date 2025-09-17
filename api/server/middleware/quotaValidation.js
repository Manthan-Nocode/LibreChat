const { UniversityQuota } = require('../../models/university');
const { UniversityUsage } = require('../../models/university');
const mongoose = require('mongoose');
const AuditService = require('../../services/auditService');
const logger = require('../../utils/logger');

/**
 * Middleware to validate user quota before processing API requests
 */
const validateQuota = async (req, res, next) => {
  try {
    // Skip quota validation if no user context (e.g., /api/config, /api/banner)
    if (!req.user) {
      return next();
    }

    // Skip quota validation for admin users
    if (req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN') {
      return next();
    }

    // Skip quota validation for certain endpoints
    const skipPaths = [
      '/balance',
      '/me',
      '/logout',
      '/refresh-token',
      '/convos',
      '/presets',
      '/prompts',
      '/search',
      '/tags',
      '/tokenizer'
    ];

    if (skipPaths.some(path => req.path.includes(path))) {
      return next();
    }

    // For chat and message endpoints, validate quota
    if (req.path.includes('/chat') || req.path.includes('/messages')) {
      const userId = req.user.id;

      // Get user quota
      const userQuota = await UniversityQuota.findOne({
        level: 'user',
        userId: userId,
        isActive: true
      });

      if (!userQuota) {
        return res.status(403).json({
          error: 'QUOTA_NOT_FOUND',
          message: 'User quota not configured. Please contact your administrator.'
        });
      }

      // Estimate tokens and cost based on request
      const estimateTokensAndCost = (req) => {
        let tokensNeeded = 0;
        let cost = 0;
        let modelTier = 'cost-optimized';

        // Estimate from request body or query parameters
        if (req.body && req.body.messages) {
          // Rough estimation: ~4 chars per token
          const totalChars = req.body.messages.reduce((sum, msg) =>
            sum + (msg.content || '').length, 0
          );
          tokensNeeded = Math.ceil(totalChars / 4);

          // Estimate cost: ~$0.002 per 1K tokens for cost-optimized models
          cost = (tokensNeeded / 1000) * 0.002;
        }

        // Check if premium model is being used
        if (req.body && req.body.model) {
          const premiumModels = ['gpt-4', 'gpt-4-turbo', 'claude-3-opus', 'claude-3-sonnet'];
          if (premiumModels.some(model => req.body.model.includes(model))) {
            modelTier = 'premium';
            cost = (tokensNeeded / 1000) * 0.01; // Higher rate for premium models
          }
        }

        return { tokensNeeded, cost, modelTier };
      };

      const { tokensNeeded, cost, modelTier } = estimateTokensAndCost(req);

      // Check if user can make request
      const quotaCheck = userQuota.canMakeRequest(tokensNeeded, cost, modelTier);

      if (!quotaCheck.allowed) {
        // Log quota violation
        await AuditService.logAction({
          userId: userId,
          action: 'QUOTA_VIOLATION',
          resourceType: 'QUOTA',
          resourceId: userId,
          details: {
            tokensNeeded,
            cost,
            modelTier,
            reason: quotaCheck.reason,
            path: req.path,
            method: req.method
          },
          req
        });

        // Return appropriate error message based on reason
        let errorMessage = 'Request exceeds quota limits';
        switch (quotaCheck.reason) {
          case 'daily_requests_exceeded':
            errorMessage = 'Daily request limit exceeded. Please try again tomorrow.';
            break;
          case 'daily_tokens_exceeded':
            errorMessage = 'Daily token limit exceeded. Please try again tomorrow.';
            break;
          case 'monthly_premium_quota_exceeded':
            errorMessage = 'Monthly premium budget exceeded. Please contact your administrator.';
            break;
          case 'monthly_token_quota_exceeded':
            errorMessage = 'Monthly token quota exceeded. Please try again next month.';
            break;
        }

        return res.status(429).json({
          error: 'QUOTA_EXCEEDED',
          message: errorMessage,
          reason: quotaCheck.reason,
          quotaStatus: {
            monthlyPremiumRemaining: userQuota.monthlyQuotas.premium.remaining,
            monthlyTokensRemaining: userQuota.monthlyQuotas.tokens.remaining,
            dailyRequestsRemaining: userQuota.dailyLimits.requests.remaining,
            dailyTokensRemaining: userQuota.dailyLimits.tokens.remaining
          }
        });
      }
    }

    next();

  } catch (error) {
    logger.error('[QuotaValidation] Error validating quota:', error);
    // Don't block requests on quota validation errors, just log and proceed
    next();
  }
};

/**
 * Middleware to consume quota after successful API request
 */
const consumeQuota = async (req, res, next) => {
  // Skip quota consumption if no user context
  if (!req.user) {
    return next();
  }

  // Only proceed for successful responses to chat/message endpoints
  if (res.statusCode >= 400 || !(
    req.path.includes('/chat') ||
    req.path.includes('/messages')
  )) {
    return next();
  }

  // Override res.json to consume quota after response
  const originalJson = res.json;
  res.json = function(data) {
    // Call original json method
    originalJson.call(this, data);

    // Consume quota asynchronously
    setImmediate(async () => {
      try {
        const userId = req.user.id;

        // Get user quota
        const userQuota = await UniversityQuota.findOne({
          level: 'user',
          userId: userId,
          isActive: true
        });

        if (!userQuota) {
          return;
        }

        // Estimate actual tokens and cost from response
        let tokensUsed = 0;
        let costIncurred = 0;
        let modelTier = 'cost-optimized';

        // Extract token usage from response if available
        if (data && data.usage) {
          tokensUsed = data.usage.total_tokens || data.usage.prompt_tokens + data.usage.completion_tokens || 0;
        }

        // Estimate based on response content
        if (data && data.choices && data.choices[0] && data.choices[0].message) {
          const responseContent = data.choices[0].message.content || '';
          const responseTokens = Math.ceil(responseContent.length / 4);
          tokensUsed = Math.max(tokensUsed, responseTokens);
        }

        // Estimate cost
        if (req.body && req.body.model) {
          const premiumModels = ['gpt-4', 'gpt-4-turbo', 'claude-3-opus', 'claude-3-sonnet'];
          modelTier = premiumModels.some(model => req.body.model.includes(model)) ? 'premium' : 'cost-optimized';
        }

        costIncurred = modelTier === 'premium'
          ? (tokensUsed / 1000) * 0.01
          : (tokensUsed / 1000) * 0.002;

        // Update quota usage
        await userQuota.consumeQuota(tokensUsed, costIncurred, modelTier);

        // Log quota consumption
        await AuditService.logAction({
          userId: userId,
          action: 'QUOTA_CONSUMED',
          resourceType: 'QUOTA',
          resourceId: userId,
          details: {
            tokensUsed,
            costIncurred,
            modelTier,
            path: req.path,
            method: req.method
          },
          req
        });

      } catch (error) {
        logger.error('[QuotaValidation] Error consuming quota:', error);
      }
    });
  };

  next();
};

/**
 * Middleware to check quota alerts and trigger notifications
 */
const checkQuotaAlerts = async (req, res, next) => {
  try {
    // Skip quota alerts if no user context
    if (!req.user) {
      return next();
    }

    const userId = req.user.id;

    // Get user quota
    const userQuota = await UniversityQuota.findOne({
      level: 'user',
      userId: userId,
      isActive: true
    });

    if (!userQuota || !userQuota.alerts.enabled) {
      return next();
    }

    const now = new Date();
    const alerts = [];

    // Check premium quota alerts
    const premiumUtilization = userQuota.monthlyQuotas.premium.allocated > 0
      ? (userQuota.monthlyQuotas.premium.used / userQuota.monthlyQuotas.premium.allocated) * 100
      : 0;

    if (premiumUtilization >= userQuota.alerts.thresholds.critical &&
        (!userQuota.alerts.lastCriticalAlert ||
         new Date(userQuota.alerts.lastCriticalAlert).getMonth() !== now.getMonth())) {
      alerts.push({
        type: 'critical',
        quotaType: 'premium',
        utilization: premiumUtilization,
        message: `Critical: Premium budget at ${premiumUtilization.toFixed(1)}% utilization`
      });
      userQuota.alerts.lastCriticalAlert = now;
    } else if (premiumUtilization >= userQuota.alerts.thresholds.warning &&
               (!userQuota.alerts.lastWarningAlert ||
                new Date(userQuota.alerts.lastWarningAlert).getDate() !== now.getDate())) {
      alerts.push({
        type: 'warning',
        quotaType: 'premium',
        utilization: premiumUtilization,
        message: `Warning: Premium budget at ${premiumUtilization.toFixed(1)}% utilization`
      });
      userQuota.alerts.lastWarningAlert = now;
    }

    // Check token quota alerts
    const tokenUtilization = userQuota.monthlyQuotas.tokens.allocated > 0
      ? (userQuota.monthlyQuotas.tokens.used / userQuota.monthlyQuotas.tokens.allocated) * 100
      : 0;

    if (tokenUtilization >= userQuota.alerts.thresholds.critical &&
        (!userQuota.alerts.lastCriticalAlert ||
         new Date(userQuota.alerts.lastCriticalAlert).getMonth() !== now.getMonth())) {
      alerts.push({
        type: 'critical',
        quotaType: 'tokens',
        utilization: tokenUtilization,
        message: `Critical: Token quota at ${tokenUtilization.toFixed(1)}% utilization`
      });
      userQuota.alerts.lastCriticalAlert = now;
    } else if (tokenUtilization >= userQuota.alerts.thresholds.warning &&
               (!userQuota.alerts.lastWarningAlert ||
                new Date(userQuota.alerts.lastWarningAlert).getDate() !== now.getDate())) {
      alerts.push({
        type: 'warning',
        quotaType: 'tokens',
        utilization: tokenUtilization,
        message: `Warning: Token quota at ${tokenUtilization.toFixed(1)}% utilization`
      });
      userQuota.alerts.lastWarningAlert = now;
    }

    // Update quota with new alert timestamps
    if (alerts.length > 0) {
      await userQuota.save();
    }

    // Attach alerts to request for potential use in response
    if (alerts.length > 0) {
      req.quotaAlerts = alerts;
    }

    next();

  } catch (error) {
    logger.error('[QuotaValidation] Error checking quota alerts:', error);
    next();
  }
};

/**
 * Middleware to auto-reset daily limits
 */
const resetDailyLimits = async (req, res, next) => {
  try {
    // Skip daily limits reset if no user context
    if (!req.user) {
      return next();
    }

    const userId = req.user.id;

    // Get user quota
    const userQuota = await UniversityQuota.findOne({
      level: 'user',
      userId: userId,
      isActive: true
    });

    if (userQuota) {
      const now = new Date();
      const lastReset = new Date(userQuota.lastDailyReset);

      // Check if daily reset is needed
      if (now.getDate() !== lastReset.getDate() ||
          now.getMonth() !== lastReset.getMonth() ||
          now.getFullYear() !== lastReset.getFullYear()) {
        await userQuota.resetDailyLimits();

        // Log daily reset
        await AuditService.logAction({
          userId: userId,
          action: 'QUOTA_RESET',
          resourceType: 'QUOTA',
          resourceId: userId,
          details: {
            resetType: 'daily',
            resetDate: now
          },
          req
        });
      }
    }

    next();

  } catch (error) {
    logger.error('[QuotaValidation] Error resetting daily limits:', error);
    next();
  }
};

module.exports = {
  validateQuota,
  consumeQuota,
  checkQuotaAlerts,
  resetDailyLimits
};