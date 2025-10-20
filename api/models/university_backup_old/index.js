const UniversityUsage = require('./UniversityUsage');
const UniversityQuota = require('./UniversityQuota');
const UniversityBudget = require('./UniversityBudget');
const University = require('./University');
const Department = require('./Department');
const UniversityReport = require('./UniversityReport');
const UniversityAudit = require('./UniversityAudit');
const UniversityViolation = require('./UniversityViolation');
const UniversityPolicy = require('./UniversityPolicy');
const UniversitySettings = require('./UniversitySettings');

// Model pricing configuration (per 1M tokens)
const MODEL_PRICING = {
  // Premium Models
  'gpt-5': { input: 1.25, output: 10.00, tier: 'premium' },
  'claude-sonnet-4': { input: 3.00, output: 15.00, tier: 'premium' },
  'gemini-2.5-pro': { input: 1.25, output: 10.00, tier: 'premium' },
  'claude-opus-4.1': { input: 15.00, output: 75.00, tier: 'premium' },
  
  // Cost-Optimized Models
  'gpt-5-mini': { input: 0.25, output: 2.00, tier: 'cost-optimized' },
  'gpt-4o-mini': { input: 0.15, output: 0.60, tier: 'cost-optimized' },
  'claude-haiku': { input: 0.25, output: 1.25, tier: 'cost-optimized' },
  'gemini-flash': { input: 0.075, output: 0.30, tier: 'cost-optimized' },
  'gpt-5-nano': { input: 0.05, output: 0.40, tier: 'cost-optimized' }
};

// Department role mappings
const ROLE_MAPPINGS = {
  student: 'student',
  faculty: 'faculty', 
  admin: 'admin',
  staff: 'faculty', // Staff gets faculty permissions
  researcher: 'faculty' // Researchers get faculty permissions
};

// University-specific helper functions
const UniversityHelpers = {
  // Calculate cost for token usage
  calculateCost(model, inputTokens, outputTokens) {
    const pricing = MODEL_PRICING[model];
    if (!pricing) {
      throw new Error(`Unknown model: ${model}`);
    }
    
    const inputCost = (inputTokens / 1000000) * pricing.input;
    const outputCost = (outputTokens / 1000000) * pricing.output;
    
    return {
      input: inputCost,
      output: outputCost,
      total: inputCost + outputCost,
      tier: pricing.tier
    };
  },

  // Get model tier
  getModelTier(model) {
    const pricing = MODEL_PRICING[model];
    return pricing ? pricing.tier : 'cost-optimized';
  },

  // Map user role to university role
  mapUserRole(originalRole) {
    return ROLE_MAPPINGS[originalRole] || 'student';
  },

  // Get default business unit from email domain
  getBusinessUnitFromEmail(email) {
    const emailDomain = email.split('@')[1];
    
    // Common enterprise business unit mappings
    const businessUnitMappings = {
      'tech.company.com': 'Technology',
      'strategy.company.com': 'Strategy',
      'digital.company.com': 'Digital',
      'ops.company.com': 'Operations',
      'finance.company.com': 'Finance',
      'marketing.company.com': 'Marketing',
      'hr.company.com': 'HR',
      'risk.company.com': 'Risk & Compliance'
    };
    
    return businessUnitMappings[emailDomain] || 'Operations';
  },

  // Backward compatibility alias
  getDepartmentFromEmail(email) {
    return this.getBusinessUnitFromEmail(email);
  },

  // Initialize user quota when user is created
  async initializeUserQuota(userId, userRole, department) {
    const mappedRole = this.mapUserRole(userRole);
    const defaultQuotas = UniversityQuota.getDefaultQuotasByRole(mappedRole);
    
    const now = new Date();
    const quota = new UniversityQuota({
      userId: userId,
      department: department,
      userRole: mappedRole,
      ...defaultQuotas,
      currentPeriod: {
        month: now.getMonth() + 1,
        year: now.getFullYear(),
        startDate: new Date(now.getFullYear(), now.getMonth(), 1),
        endDate: new Date(now.getFullYear(), now.getMonth() + 1, 0)
      }
    });
    
    return quota.save();
  },

  // Track usage and update quotas
  async trackUsage(userId, conversationId, messageId, model, inputTokens, outputTokens, success = true, errorCode = null) {
    try {
      // Calculate cost
      const cost = this.calculateCost(model, inputTokens, outputTokens);
      const totalTokens = inputTokens + outputTokens;
      
      // Get user info for business unit and role
      const User = require('../../../models/User'); // Adjust path as needed
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }
      
      const department = user.businessUnit || this.getBusinessUnitFromEmail(user.email);
      const userRole = this.mapUserRole(user.role);
      
      // Create usage record
      const usage = new UniversityUsage({
        userId: userId,
        sessionId: `session_${Date.now()}`, // You might want to track actual session IDs
        conversationId: conversationId,
        messageId: messageId,
        model: model,
        tokensUsed: {
          input: inputTokens,
          output: outputTokens,
          total: totalTokens
        },
        cost: cost,
        modelTier: cost.tier,
        department: department,
        userRole: userRole,
        success: success,
        errorCode: errorCode,
        responseTime: new Date()
      });
      
      // Update user quota if request was successful
      if (success) {
        const quota = await UniversityQuota.findOne({ userId: userId });
        if (quota) {
          await quota.consumeQuota(totalTokens, cost.total, cost.tier);
        }
        
        // Update department budget
        const budget = await UniversityBudget.getCurrentBudget(department);
        if (budget) {
          await budget.recordSpending(cost.total, cost.tier);
        }
      }
      
      return usage.save();
    } catch (error) {
      console.error('Error tracking usage:', error);
      throw error;
    }
  },

  // Check if user can make request
  async canUserMakeRequest(userId, model, estimatedTokens = 1000) {
    try {
      const quota = await UniversityQuota.findOne({ userId: userId });
      if (!quota) {
        return { allowed: false, reason: 'quota_not_found' };
      }
      
      const cost = this.calculateCost(model, estimatedTokens, estimatedTokens);
      const quotaCheck = quota.canMakeRequest(estimatedTokens * 2, cost.total, cost.tier);
      
      if (!quotaCheck.allowed) {
        return quotaCheck;
      }
      
      // Check department budget
      const department = quota.department;
      const budget = await UniversityBudget.getCurrentBudget(department);
      
      if (budget) {
        const budgetCheck = budget.canSpend(cost.total, cost.tier);
        if (!budgetCheck.allowed) {
          return budgetCheck;
        }
      }
      
      return { allowed: true };
    } catch (error) {
      console.error('Error checking user request permission:', error);
      return { allowed: false, reason: 'system_error' };
    }
  },

  // Get user analytics summary
  async getUserAnalytics(userId, days = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    
    const analytics = await UniversityUsage.aggregate([
      {
        $match: {
          userId: userId,
          requestTime: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$requestTime' } },
            model: '$model'
          },
          totalCost: { $sum: '$cost.total' },
          totalTokens: { $sum: '$tokensUsed.total' },
          requestCount: { $sum: 1 }
        }
      },
      {
        $sort: { '_id.date': 1 }
      }
    ]);
    
    return analytics;
  }
};

module.exports = {
  UniversityUsage,
  UniversityQuota,
  UniversityBudget,
  University,
  Department,
  UniversityReport,
  UniversityAudit,
  UniversityViolation,
  UniversityPolicy,
  UniversitySettings,
  MODEL_PRICING,
  ROLE_MAPPINGS,
  UniversityHelpers
};