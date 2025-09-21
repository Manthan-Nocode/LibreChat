const { UniversityUsage, User } = require('../models');
const { UniversityHelpers } = require('../models/university');

const trackUniversityUsage = async (req, res, next) => {
  // Only track for university users
  if (!req.user?.universityId) {
    return next();
  }

  const startTime = Date.now();

  // Store original res.json to intercept response
  const originalJson = res.json;

  res.json = function(data) {
    // Calculate response time
    const responseTime = Date.now() - startTime;

    // Extract usage information from response
    const usage = extractUsageFromResponse(data, req, responseTime);

    if (usage) {
      // Async usage tracking (don't block response)
      trackUsageAsync(usage, req.user);
    }

    // Call original json method
    return originalJson.call(this, data);
  };

  next();
};

async function trackUsageAsync(usage, user) {
  try {
    const usageRecord = new UniversityUsage({
      userId: user.id,
      sessionId: usage.sessionId,
      conversationId: usage.conversationId,
      messageId: usage.messageId,
      model: usage.model,
      tokensUsed: {
        input: usage.promptTokens || 0,
        output: usage.completionTokens || 0,
        total: usage.totalTokens || 0
      },
      cost: usage.cost || { input: 0, output: 0, total: 0 },
      modelTier: usage.modelTier || 'cost-optimized',
      department: user.department || UniversityHelpers.getDepartmentFromEmail(user.email),
      userRole: UniversityHelpers.mapUserRole(user.role),
      requestTime: usage.timestamp || new Date(),
      responseTime: usage.responseTime || new Date(),
      latency: usage.responseTime || 0,
      success: usage.status !== 'error',
      errorCode: usage.errorCode
    });

    await usageRecord.save();

    // Update budget tracking if successful
    if (usageRecord.success) {
      await updateBudgetSpending(user.universityId, usageRecord.cost.total);
    }

  } catch (error) {
    console.error('Usage tracking error:', error);
    // Don't throw - usage tracking should not break the main request
  }
}

function extractUsageFromResponse(data, req, responseTime) {
  // Extract usage information based on endpoint and response
  const endpoint = req.path;

  if (endpoint.includes('/ask') || endpoint.includes('/chat')) {
    return {
      sessionId: req.headers['x-session-id'] || `session_${Date.now()}`,
      conversationId: data.conversationId || req.body?.conversationId,
      messageId: data.messageId,
      model: data.model || req.body?.model || 'unknown',
      endpoint: endpoint,
      promptTokens: data.usage?.prompt_tokens || estimateTokens(req.body?.text || req.body?.messages?.[0]?.content || ''),
      completionTokens: data.usage?.completion_tokens || estimateTokens(data.text || data.content || ''),
      totalTokens: data.usage?.total_tokens || 0,
      cost: calculateCost(data.model || req.body?.model || 'unknown', data.usage),
      responseTime: responseTime,
      timestamp: new Date(),
      status: data.error ? 'error' : 'success',
      errorCode: data.error?.code
    };
  }

  return null;
}

function calculateCost(model, usage) {
  // Cost calculation based on model and tokens
  const costPerToken = {
    'gpt-5': 0.00006,
    'gpt-5-mini': 0.000002,
    'gpt-4o-mini': 0.000002,
    'claude-sonnet-4': 0.00008,
    'claude-haiku': 0.000002,
    'gemini-2.5-pro': 0.00006,
    'gemini-flash': 0.000002
  };

  const rate = costPerToken[model] || 0.00001;
  const totalTokens = usage?.total_tokens || 0;

  return {
    input: (usage?.prompt_tokens || 0) * rate,
    output: (usage?.completion_tokens || 0) * rate,
    total: totalTokens * rate
  };
}

function estimateTokens(text) {
  if (!text) return 0;
  // Rough estimation: 1 token ≈ 0.75 words
  return Math.ceil(text.split(' ').length / 0.75);
}

async function updateBudgetSpending(universityId, cost) {
  const { UniversityBudget } = require('../models/university');

  try {
    const budget = await UniversityBudget.findOne({ universityId });
    if (!budget) return;

    budget.spent.total += cost;

    // Check alert thresholds
    const usagePercentage = (budget.spent.total / budget.allocations.total) * 100;

    // Update alerts
    budget.alerts.forEach(alert => {
      if (!alert.triggered && usagePercentage >= alert.threshold) {
        alert.triggered = true;
        alert.triggeredAt = new Date();
      }
    });

    // Update status
    if (usagePercentage >= 100) {
      budget.status = 'exceeded';
    } else if (usagePercentage >= 90) {
      budget.status = 'critical';
    } else if (usagePercentage >= 75) {
      budget.status = 'warning';
    }

    await budget.save();

  } catch (error) {
    console.error('Budget update error:', error);
  }
}

module.exports = { trackUniversityUsage };