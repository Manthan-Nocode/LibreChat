const { UniversityQuota } = require('../models/university/UniversityQuota');
const { UniversityBudget } = require('../models/university/UniversityBudget');
const { UniversityUsage } = require('../models/university/UniversityUsage');
const { Department } = require('../models/university/Department');
const { logger } = require('~/config');

/**
 * Database Validation Service
 * Provides comprehensive validation for all database operations
 */
class DatabaseValidationService {
  /**
   * Validate user quota data before creation/update
   */
  async validateUserQuota(quotaData, isUpdate = false) {
    const errors = [];

    // Validate required fields
    if (!isUpdate && !quotaData.userId) {
      errors.push('User ID is required');
    }

    if (!quotaData.userRole) {
      errors.push('User role is required');
    } else if (!['student', 'faculty', 'admin'].includes(quotaData.userRole)) {
      errors.push('Invalid user role');
    }

    // Validate department
    if (quotaData.department) {
      const department = await Department.findOne({ 
        name: quotaData.department, 
        status: 'active' 
      });
      if (!department) {
        errors.push('Invalid or inactive department');
      }
    }

    // Validate quota values
    if (quotaData.monthlyQuotas) {
      if (quotaData.monthlyQuotas.premium) {
        if (quotaData.monthlyQuotas.premium.allocated < 0) {
          errors.push('Premium quota allocation cannot be negative');
        }
        if (quotaData.monthlyQuotas.premium.allocated > 10000) {
          errors.push('Premium quota allocation cannot exceed $10,000');
        }
      }

      if (quotaData.monthlyQuotas.tokens) {
        if (quotaData.monthlyQuotas.tokens.allocated < 0) {
          errors.push('Token quota allocation cannot be negative');
        }
        if (quotaData.monthlyQuotas.tokens.allocated > 100000000) {
          errors.push('Token quota allocation cannot exceed 100M');
        }
      }
    }

    // Validate daily limits
    if (quotaData.dailyLimits) {
      if (quotaData.dailyLimits.requests) {
        if (quotaData.dailyLimits.requests.allocated < 1) {
          errors.push('Daily request limit must be at least 1');
        }
        if (quotaData.dailyLimits.requests.allocated > 10000) {
          errors.push('Daily request limit cannot exceed 10,000');
        }
      }

      if (quotaData.dailyLimits.tokens) {
        if (quotaData.dailyLimits.tokens.allocated < 1) {
          errors.push('Daily token limit must be at least 1');
        }
        if (quotaData.dailyLimits.tokens.allocated > 1000000) {
          errors.push('Daily token limit cannot exceed 1M');
        }
      }
    }

    // Validate overrides
    if (quotaData.overrides) {
      if (quotaData.overrides.unlimitedAccess && quotaData.userRole !== 'admin') {
        errors.push('Only admin users can have unlimited access');
      }

      if (quotaData.overrides.customPremiumQuota !== undefined) {
        if (quotaData.overrides.customPremiumQuota < 0) {
          errors.push('Custom premium quota cannot be negative');
        }
        if (quotaData.overrides.customPremiumQuota > 50000) {
          errors.push('Custom premium quota cannot exceed $50,000');
        }
      }

      if (quotaData.overrides.customTokenQuota !== undefined) {
        if (quotaData.overrides.customTokenQuota < 0) {
          errors.push('Custom token quota cannot be negative');
        }
        if (quotaData.overrides.customTokenQuota > 1000000000) {
          errors.push('Custom token quota cannot exceed 1B');
        }
      }
    }

    // Check for duplicate user quota (only for creation)
    if (!isUpdate && quotaData.userId) {
      const existingQuota = await UniversityQuota.findOne({ userId: quotaData.userId });
      if (existingQuota) {
        errors.push('User quota already exists for this user');
      }
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * Validate budget data before creation/update
   */
  async validateBudget(budgetData, isUpdate = false) {
    const errors = [];

    // Validate required fields
    if (!budgetData.department) {
      errors.push('Department is required');
    } else {
      const department = await Department.findOne({ 
        name: budgetData.department, 
        status: 'active' 
      });
      if (!department) {
        errors.push('Invalid or inactive department');
      }
    }

    if (!budgetData.period) {
      errors.push('Budget period is required');
    } else {
      if (!budgetData.period.start || !budgetData.period.end) {
        errors.push('Start and end dates are required');
      } else if (new Date(budgetData.period.start) >= new Date(budgetData.period.end)) {
        errors.push('End date must be after start date');
      }

      if (!budgetData.period.year || budgetData.period.year < 2020 || budgetData.period.year > 2030) {
        errors.push('Invalid year specified');
      }

      if (budgetData.period.month && (budgetData.period.month < 1 || budgetData.period.month > 12)) {
        errors.push('Invalid month specified');
      }
    }

    // Validate budget period
    if (!budgetData.budgetPeriod) {
      errors.push('Budget period type is required');
    } else if (!['monthly', 'semester', 'yearly'].includes(budgetData.budgetPeriod)) {
      errors.push('Invalid budget period type');
    }

    // Validate allocations
    if (!budgetData.allocations) {
      errors.push('Budget allocations are required');
    } else {
      if (budgetData.allocations.total === undefined) {
        errors.push('Total allocation is required');
      } else if (budgetData.allocations.total < 0) {
        errors.push('Total allocation cannot be negative');
      } else if (budgetData.allocations.total > 1000000) {
        errors.push('Total allocation cannot exceed $1,000,000');
      }

      // Validate allocation components
      const calculatedTotal = (budgetData.allocations.premium || 0) + 
                              (budgetData.allocations.costOptimized || 0) + 
                              (budgetData.allocations.emergency || 0);
      
      if (Math.abs(budgetData.allocations.total - calculatedTotal) > 0.01) {
        errors.push('Total allocation must equal premium + cost-optimized + emergency');
      }

      if (budgetData.allocations.premium < 0) {
        errors.push('Premium allocation cannot be negative');
      }
      if (budgetData.allocations.premium > 500000) {
        errors.push('Premium allocation cannot exceed $500,000');
      }

      if (budgetData.allocations.costOptimized < 0) {
        errors.push('Cost-optimized allocation cannot be negative');
      }
      if (budgetData.allocations.costOptimized > 750000) {
        errors.push('Cost-optimized allocation cannot exceed $750,000');
      }

      if (budgetData.allocations.emergency < 0) {
        errors.push('Emergency allocation cannot be negative');
      }
      if (budgetData.allocations.emergency > 100000) {
        errors.push('Emergency allocation cannot exceed $100,000');
      }
    }

    // Validate spending (for updates)
    if (isUpdate && budgetData.spent) {
      if (budgetData.spent.total < 0) {
        errors.push('Total spent cannot be negative');
      }
      if (budgetData.spent.premium < 0) {
        errors.push('Premium spent cannot be negative');
      }
      if (budgetData.spent.costOptimized < 0) {
        errors.push('Cost-optimized spent cannot be negative');
      }

      // Ensure spending doesn't exceed allocations
      if (budgetData.allocations && budgetData.spent) {
        if (budgetData.spent.total > budgetData.allocations.total) {
          errors.push('Total spending cannot exceed total allocation');
        }
        if (budgetData.spent.premium > budgetData.allocations.premium) {
          errors.push('Premium spending cannot exceed premium allocation');
        }
        if (budgetData.spent.costOptimized > budgetData.allocations.costOptimized) {
          errors.push('Cost-optimized spending cannot exceed cost-optimized allocation');
        }
      }
    }

    // Validate alert thresholds
    if (budgetData.alerts && budgetData.alerts.thresholds) {
      const { warning, critical, emergency } = budgetData.alerts.thresholds;
      
      if (warning < 1 || warning > 100) {
        errors.push('Warning threshold must be between 1-100%');
      }
      if (critical < 1 || critical > 100) {
        errors.push('Critical threshold must be between 1-100%');
      }
      if (emergency < 1 || emergency > 100) {
        errors.push('Emergency threshold must be between 1-100%');
      }
      if (critical <= warning) {
        errors.push('Critical threshold must be greater than warning threshold');
      }
      if (emergency <= critical) {
        errors.push('Emergency threshold must be greater than critical threshold');
      }
    }

    // Check for overlapping budgets (only for creation)
    if (!isUpdate && budgetData.department && budgetData.period) {
      const overlappingBudget = await UniversityBudget.findOne({
        department: budgetData.department,
        'period.start': { $lte: new Date(budgetData.period.end) },
        'period.end': { $gte: new Date(budgetData.period.start) },
        _id: { $ne: budgetData._id } // Exclude current budget for updates
      });

      if (overlappingBudget) {
        errors.push('Budget period overlaps with existing budget for this department');
      }
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * Validate department data before creation/update
   */
  async validateDepartment(departmentData, isUpdate = false) {
    const errors = [];

    // Validate required fields
    if (!departmentData.name) {
      errors.push('Department name is required');
    } else {
      // Check for unique name (case-insensitive)
      const existingDept = await Department.findOne({ 
        name: { $regex: new RegExp(`^${departmentData.name}$`, 'i') },
        _id: { $ne: departmentData._id }
      });
      if (existingDept) {
        errors.push('Department name already exists');
      }
    }

    if (!departmentData.code) {
      errors.push('Department code is required');
    } else {
      // Check for unique code (case-insensitive)
      const existingCode = await Department.findOne({ 
        code: departmentData.code.toUpperCase(),
        _id: { $ne: departmentData._id }
      });
      if (existingCode) {
        errors.push('Department code already exists');
      }
    }

    // Validate settings
    if (departmentData.settings) {
      if (departmentData.settings.defaultBudget !== undefined) {
        if (departmentData.settings.defaultBudget < 0) {
          errors.push('Default budget cannot be negative');
        }
        if (departmentData.settings.defaultBudget > 100000) {
          errors.push('Default budget cannot exceed $100,000');
        }
      }

      if (departmentData.settings.defaultDailyAPILimit !== undefined) {
        if (departmentData.settings.defaultDailyAPILimit < 1) {
          errors.push('Daily API limit must be at least 1');
        }
        if (departmentData.settings.defaultDailyAPILimit > 10000) {
          errors.push('Daily API limit cannot exceed 10,000');
        }
      }

      if (departmentData.settings.defaultMonthlyAPILimit !== undefined) {
        if (departmentData.settings.defaultMonthlyAPILimit < 1) {
          errors.push('Monthly API limit must be at least 1');
        }
        if (departmentData.settings.defaultMonthlyAPILimit > 300000) {
          errors.push('Monthly API limit cannot exceed 300,000');
        }
      }

      // Validate allowed models
      if (departmentData.settings.allowedModels && departmentData.settings.allowedModels.length === 0) {
        errors.push('At least one model must be allowed for the department');
      }

      // Validate auto-enrollment
      if (departmentData.settings.autoEnrollment) {
        if (departmentData.settings.autoEnrollment.enabled && 
            !departmentData.settings.autoEnrollment.emailDomains?.length && 
            !departmentData.settings.autoEnrollment.emailPatterns?.length) {
          errors.push('At least one email domain or pattern must be specified when auto-enrollment is enabled');
        }
      }
    }

    // Validate head information
    if (departmentData.head) {
      if (departmentData.head.name && !departmentData.head.email) {
        errors.push('Head email is required when head name is provided');
      }
      if (departmentData.head.email && !departmentData.head.name) {
        errors.push('Head name is required when head email is provided');
      }
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * Validate usage data before creation
   */
  async validateUsage(usageData) {
    const errors = [];

    // Validate required fields
    if (!usageData.userId) {
      errors.push('User ID is required');
    }

    if (!usageData.sessionId) {
      errors.push('Session ID is required');
    }

    if (!usageData.model) {
      errors.push('Model is required');
    } else {
      const validModels = [
        'gpt-5', 'claude-sonnet-4', 'gemini-2.5-pro', 'claude-opus-4.1',
        'gpt-5-mini', 'gpt-4o-mini', 'claude-haiku', 'gemini-flash', 'gpt-5-nano'
      ];
      if (!validModels.includes(usageData.model)) {
        errors.push('Invalid model specified');
      }
    }

    // Validate tokens
    if (usageData.tokensUsed) {
      if (usageData.tokensUsed.input < 0) {
        errors.push('Input tokens cannot be negative');
      }
      if (usageData.tokensUsed.input > 1000000) {
        errors.push('Input tokens cannot exceed 1M');
      }
      if (usageData.tokensUsed.output < 0) {
        errors.push('Output tokens cannot be negative');
      }
      if (usageData.tokensUsed.output > 1000000) {
        errors.push('Output tokens cannot exceed 1M');
      }
      if (usageData.tokensUsed.total !== usageData.tokensUsed.input + usageData.tokensUsed.output) {
        errors.push('Total tokens must equal input + output tokens');
      }
    }

    // Validate costs
    if (usageData.cost) {
      if (usageData.cost.input < 0) {
        errors.push('Input cost cannot be negative');
      }
      if (usageData.cost.input > 100) {
        errors.push('Input cost cannot exceed $100');
      }
      if (usageData.cost.output < 0) {
        errors.push('Output cost cannot be negative');
      }
      if (usageData.cost.output > 1000) {
        errors.push('Output cost cannot exceed $1,000');
      }
      if (Math.abs(usageData.cost.total - (usageData.cost.input + usageData.cost.output)) > 0.001) {
        errors.push('Total cost must equal input + output cost');
      }

      // Validate cost per token ratios
      if (usageData.tokensUsed.input > 0) {
        const inputCostPerToken = usageData.cost.input / usageData.tokensUsed.input;
        if (inputCostPerToken > 0.001) {
          errors.push('Input cost per token is too high');
        }
      }
      if (usageData.tokensUsed.output > 0) {
        const outputCostPerToken = usageData.cost.output / usageData.tokensUsed.output;
        if (outputCostPerToken > 0.01) {
          errors.push('Output cost per token is too high');
        }
      }
    }

    // Validate model tier
    if (!usageData.modelTier) {
      errors.push('Model tier is required');
    } else if (!['premium', 'cost-optimized'].includes(usageData.modelTier)) {
      errors.push('Invalid model tier');
    } else {
      // Validate model tier matches model
      const premiumModels = ['gpt-5', 'claude-sonnet-4', 'gemini-2.5-pro', 'claude-opus-4.1'];
      const isPremium = premiumModels.includes(usageData.model);
      
      if (isPremium && usageData.modelTier !== 'premium') {
        errors.push('Premium models must have premium tier');
      }
      if (!isPremium && usageData.modelTier !== 'cost-optimized') {
        errors.push('Cost-optimized models must have cost-optimized tier');
      }
    }

    // Validate response times
    if (usageData.responseTime && usageData.requestTime) {
      if (new Date(usageData.responseTime) < new Date(usageData.requestTime)) {
        errors.push('Response time must be after request time');
      }
    }

    if (usageData.latency !== undefined) {
      if (usageData.latency < 0) {
        errors.push('Latency cannot be negative');
      }
      if (usageData.latency > 300000) {
        errors.push('Latency cannot exceed 5 minutes');
      }
    }

    // Validate success/error consistency
    if (!usageData.success && !usageData.errorCode) {
      errors.push('Failed requests must have an error code');
    }
    if (usageData.success && usageData.errorCode) {
      errors.push('Successful requests should not have error codes');
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * Validate bulk operations
   */
  async validateBulkOperation(operationType, items) {
    const errors = [];
    const validOperations = ['userCreate', 'userUpdate', 'quotaUpdate', 'budgetCreate'];

    if (!validOperations.includes(operationType)) {
      errors.push('Invalid bulk operation type');
    }

    if (!Array.isArray(items) || items.length === 0) {
      errors.push('Items must be a non-empty array');
    }

    if (items.length > 1000) {
      errors.push('Bulk operations cannot exceed 1000 items');
    }

    // Validate each item based on operation type
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      let itemErrors = [];

      switch (operationType) {
        case 'userCreate':
          // Validate user creation data
          if (!item.email) {
            itemErrors.push('Email is required');
          }
          if (!item.name) {
            itemErrors.push('Name is required');
          }
          break;
        
        case 'quotaUpdate':
          const quotaValidation = await this.validateUserQuota(item, true);
          itemErrors = quotaValidation.errors;
          break;
        
        case 'budgetCreate':
          const budgetValidation = await this.validateBudget(item, false);
          itemErrors = budgetValidation.errors;
          break;
      }

      if (itemErrors.length > 0) {
        errors.push(`Item ${i + 1}: ${itemErrors.join(', ')}`);
      }
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * Validate data retention compliance
   */
  async validateDataRetention() {
    const errors = [];
    const now = new Date();
    
    // Check UniversityUsage retention (30 days)
    const usageCutoff = new Date(now.getTime() - 35 * 24 * 60 * 60 * 1000); // 35 days ago
    const oldUsageRecords = await UniversityUsage.countDocuments({
      createdAt: { $lt: usageCutoff }
    });

    if (oldUsageRecords > 0) {
      errors.push(`Found ${oldUsageRecords} usage records older than 30 days`);
    }

    // Check AuditLog retention (1 year for most, 7 years for security events)
    const auditCutoff = new Date(now.getTime() - 400 * 24 * 60 * 60 * 1000); // 400 days ago
    const oldAuditRecords = await AuditLog.countDocuments({
      createdAt: { $lt: auditCutoff },
      severity: { $in: ['LOW', 'MEDIUM'] }
    });

    if (oldAuditRecords > 0) {
      errors.push(`Found ${oldAuditRecords} audit records older than 1 year (LOW/MEDIUM severity)`);
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * Validate database integrity
   */
  async validateDatabaseIntegrity() {
    const errors = [];
    
    try {
      // Check for orphaned user quotas (no corresponding user)
      const User = require('../../../models/User');
      const orphanedQuotas = await UniversityQuota.aggregate([
        {
          $lookup: {
            from: 'users',
            localField: 'userId',
            foreignField: '_id',
            as: 'user'
          }
        },
        {
          $match: {
            user: { $size: 0 }
          }
        }
      ]);

      if (orphanedQuotas.length > 0) {
        errors.push(`Found ${orphanedQuotas.length} orphaned user quotas`);
      }

      // Check for budgets with invalid departments
      const invalidDepartmentBudgets = await UniversityBudget.aggregate([
        {
          $lookup: {
            from: 'departments',
            localField: 'department',
            foreignField: 'name',
            as: 'dept'
          }
        },
        {
          $match: {
            dept: { $size: 0 }
          }
        }
      ]);

      if (invalidDepartmentBudgets.length > 0) {
        errors.push(`Found ${invalidDepartmentBudgets.length} budgets with invalid departments`);
      }

      // Check for data consistency in usage records
      const inconsistentUsage = await UniversityUsage.find({
        $expr: {
          $ne: ['$tokensUsed.total', { $add: ['$tokensUsed.input', '$tokensUsed.output'] }]
        }
      });

      if (inconsistentUsage.length > 0) {
        errors.push(`Found ${inconsistentUsage.length} usage records with inconsistent token counts`);
      }

    } catch (error) {
      errors.push(`Database integrity check failed: ${error.message}`);
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }
}

// Create singleton instance
const databaseValidationService = new DatabaseValidationService();

module.exports = databaseValidationService;