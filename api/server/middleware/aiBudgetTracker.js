const { logger } = require('@librechat/data-schemas');
const UniversityUsage = require('~/models/university/UniversityUsage');
const { User } = require('~/db/models');

/**
 * Middleware to track AI model usage and costs for budget/compliance monitoring
 * This should be added to AI endpoint routes like /api/edit/* to track actual model usage
 */
class AIBudgetTracker {
  constructor() {
    // Model pricing per 1M tokens (in USD)
    this.modelPricing = {
      // OpenAI Models
      'gpt-4': { input: 30, output: 60 },
      'gpt-4-turbo': { input: 10, output: 30 },
      'gpt-4o': { input: 5, output: 15 },
      'gpt-4o-mini': { input: 0.15, output: 0.6 },
      'gpt-3.5-turbo': { input: 0.5, output: 1.5 },
      'gpt-5': { input: 100, output: 200 },
      'gpt-5-mini': { input: 5, output: 10 },
      'gpt-5-nano': { input: 1, output: 2 },
      
      // Anthropic Models
      'claude-3-opus': { input: 15, output: 75 },
      'claude-3.5-sonnet': { input: 3, output: 15 },
      'claude-3-haiku': { input: 0.25, output: 1.25 },
      'claude-sonnet-4': { input: 20, output: 80 },
      'claude-opus-4.1': { input: 25, output: 100 },
      
      // Google Models  
      'gemini-1.5-pro': { input: 3.5, output: 10.5 },
      'gemini-1.5-flash': { input: 0.075, output: 0.3 },
      'gemini-2.5-pro': { input: 10, output: 30 },
      
      // Custom/OpenRouter Models
      'x-ai/grok-beta': { input: 5, output: 15 },
    };
  }

  /**
   * Create middleware for tracking AI usage after response completion
   */
  createTrackingMiddleware() {
    const tracker = this;
    return (req, res, next) => {
      const originalEnd = res.end;
      const startTime = Date.now();
      
      // Capture response data
      let responseTokens = 0;
      let inputTokens = 0;
      let modelName = '';
      
      // Override res.end to capture when response is complete
      res.end = async function(...args) {
        const duration = Date.now() - startTime;
        
        try {
          // Extract model and token information from the request/response
          modelName = req.body?.model || req.query?.model || 'unknown';
          
          // Estimate tokens from request/response (this is a simplified approach)
          const requestText = JSON.stringify(req.body?.messages || req.body?.prompt || '');
          inputTokens = Math.ceil(requestText.length / 4); // Rough estimation: 1 token ≈ 4 characters
          
          // For responses, we need to capture from the streaming data or body
          if (args[0] && typeof args[0] === 'string') {
            responseTokens = Math.ceil(args[0].length / 4);
          }
          
          // Track the usage using the tracker instance
          await tracker.trackAIUsage({
            userId: req.user?.id || req.user?._id,
            userEmail: req.user?.email,
            modelName,
            inputTokens,
            outputTokens: responseTokens,
            totalTokens: inputTokens + responseTokens,
            duration,
            endpoint: req.path,
            conversationId: req.body?.conversationId,
            messageId: req.body?.messageId,
            userAgent: req.get('User-Agent'),
            ipAddress: req.ip,
            sessionID: req.sessionID
          });
          
        } catch (error) {
          logger.error('❌ Budget tracking failed:', error);
        }
        
        // Call original res.end
        originalEnd.apply(this, args);
      };
      
      next();
    };
  }

  /**
   * Track AI usage in database with proper cost calculation
   */
  async trackAIUsage(usageData) {
    try {
      const {
        userId,
        userEmail,
        modelName,
        inputTokens,
        outputTokens,
        totalTokens,
        duration,
        endpoint,
        conversationId,
        messageId,
        userAgent,
        ipAddress
      } = usageData;

      if (!userId || !modelName) {
        logger.warn('⚠️ Incomplete usage data for tracking:', { userId, modelName });
        return;
      }

      // Get user details for department info
      const user = await User.findById(userId);
      if (!user) {
        logger.warn('⚠️ User not found for budget tracking:', userId);
        return;
      }

      // Calculate costs based on model pricing
      const pricing = this.modelPricing[modelName] || { input: 1, output: 2 }; // Default pricing
      const inputCost = (inputTokens / 1000000) * pricing.input;
      const outputCost = (outputTokens / 1000000) * pricing.output;
      const totalCost = inputCost + outputCost;

      // Determine model tier
      const premiumModels = ['gpt-5', 'claude-opus-4.1', 'claude-sonnet-4', 'gemini-2.5-pro'];
      const modelTier = premiumModels.includes(modelName) ? 'premium' : 'cost-optimized';

      // Determine user role for the model
      const userRole = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' ? 'admin' : 
                      (user.role === 'FACULTY' ? 'faculty' : 'student');

      // Create usage record
      const usageRecord = new UniversityUsage({
        userId,
        sessionId: usageData.sessionID || `session_${Date.now()}`,
        conversationId,
        messageId,
        model: modelName,
        tokensUsed: {
          input: inputTokens,
          output: outputTokens,
          total: totalTokens
        },
        cost: {
          input: inputCost,
          output: outputCost,
          total: totalCost
        },
        modelTier,
        department: user.departmentId ? user.departmentId.toString() : null,
        userRole,
        requestType: 'AI_COMPLETION',
        endpoint,
        method: 'POST',
        statusCode: 200,
        responseTime: duration,
        requestTime: new Date(Date.now() - duration),
        responseTime: new Date(),
        latency: duration,
        success: true,
        metadata: {
          userAgent,
          ipAddress,
          userEmail,
          category: 'ai_request',
          riskLevel: 1,
          complianceFlags: []
        },
        timestamp: new Date()
      });

      await usageRecord.save();

      logger.info(`💰 AI Usage Tracked: ${userEmail} used ${modelName} - Input: ${inputTokens} tokens ($${inputCost.toFixed(4)}), Output: ${outputTokens} tokens ($${outputCost.toFixed(4)}), Total: $${totalCost.toFixed(4)}`);

      // Emit real-time update to admin panels
      if (global.webSocketIO) {
        global.webSocketIO.emit('budgetUpdate', {
          type: 'ai_usage',
          data: {
            userId,
            userEmail,
            modelName,
            cost: totalCost,
            tokens: totalTokens,
            timestamp: new Date()
          }
        });
      }

    } catch (error) {
      logger.error('❌ Failed to track AI usage:', error);
    }
  }

  /**
   * Get middleware function for use in routes
   */
  middleware() {
    return this.createTrackingMiddleware();
  }
}

// Export singleton instance
const aiBudgetTracker = new AIBudgetTracker();
module.exports = aiBudgetTracker;