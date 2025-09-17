const { UniversityQuota } = require('../models/university');
const { UniversityUsage } = require('../models/university');
const { UniversityBudget } = require('../models/university');
const { User } = require('../models');
const mongoose = require('mongoose');
const AuditService = require('./auditService');
const logger = require('../utils/logger');

class QuotaService {
  /**
   * Create or update user quota based on user role and department
   */
  static async ensureUserQuota(userId, department, userRole) {
    try {
      // Check if quota already exists
      let quota = await UniversityQuota.findOne({
        level: 'user',
        userId: userId,
        isActive: true
      });

      if (quota) {
        // Update existing quota if department or role changed
        if (quota.department !== department || quota.userRole !== userRole) {
          quota.department = department;
          quota.userRole = userRole;

          // Get default quotas for the new role
          const defaultQuotas = UniversityQuota.getDefaultQuotasByRole(userRole);

          quota.monthlyQuotas = defaultQuotas.monthlyQuotas;
          quota.dailyLimits = defaultQuotas.dailyLimits;

          await quota.save();

          logger.info(`[QuotaService] Updated quota for user ${userId} to role ${userRole}`);
        }

        return quota;
      }

      // Create new quota
      const defaultQuotas = UniversityQuota.getDefaultQuotasByRole(userRole);

      quota = new UniversityQuota({
        level: 'user',
        userId: userId,
        department: department,
        userRole: userRole,
        monthlyQuotas: defaultQuotas.monthlyQuotas,
        dailyLimits: defaultQuotas.dailyLimits,
        currentPeriod: {
          month: new Date().getMonth() + 1,
          year: new Date().getFullYear(),
          startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
          endDate: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0)
        }
      });

      await quota.save();

      logger.info(`[QuotaService] Created new quota for user ${userId} with role ${userRole}`);

      return quota;

    } catch (error) {
      logger.error('[QuotaService] Error ensuring user quota:', error);
      throw error;
    }
  }

  /**
   * Create or update department quota
   */
  static async ensureDepartmentQuota(department, userRole = 'faculty') {
    try {
      // Check if quota already exists
      let quota = await UniversityQuota.findOne({
        level: 'department',
        department: department,
        isActive: true
      });

      if (quota) {
        return quota;
      }

      // Create new department quota with higher limits
      const defaultQuotas = UniversityQuota.getDefaultQuotasByRole(userRole);

      // Scale up department quotas (5x individual user quotas)
      quota = new UniversityQuota({
        level: 'department',
        department: department,
        userRole: userRole,
        monthlyQuotas: {
          premium: {
            allocated: defaultQuotas.monthlyQuotas.premium.allocated * 5,
            used: 0,
            remaining: defaultQuotas.monthlyQuotas.premium.allocated * 5
          },
          tokens: {
            allocated: defaultQuotas.monthlyQuotas.tokens.allocated * 5,
            used: 0,
            remaining: defaultQuotas.monthlyQuotas.tokens.allocated * 5
          }
        },
        dailyLimits: {
          requests: {
            allocated: defaultQuotas.dailyLimits.requests.allocated * 10,
            used: 0,
            remaining: defaultQuotas.dailyLimits.requests.allocated * 10
          },
          tokens: {
            allocated: defaultQuotas.dailyLimits.tokens.allocated * 5,
            used: 0,
            remaining: defaultQuotas.dailyLimits.tokens.allocated * 5
          }
        },
        currentPeriod: {
          month: new Date().getMonth() + 1,
          year: new Date().getFullYear(),
          startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
          endDate: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0)
        }
      });

      await quota.save();

      logger.info(`[QuotaService] Created new department quota for ${department}`);

      return quota;

    } catch (error) {
      logger.error('[QuotaService] Error ensuring department quota:', error);
      throw error;
    }
  }

  /**
   * Create or update university quota
   */
  static async ensureUniversityQuota() {
    try {
      // Check if quota already exists
      let quota = await UniversityQuota.findOne({
        level: 'university',
        isActive: true
      });

      if (quota) {
        return quota;
      }

      // Create university quota with very high limits
      quota = new UniversityQuota({
        level: 'university',
        department: 'University',
        userRole: 'admin',
        monthlyQuotas: {
          premium: {
            allocated: 50000.00, // $50,000 monthly premium budget
            used: 0,
            remaining: 50000.00
          },
          tokens: {
            allocated: 100000000, // 100M tokens monthly
            used: 0,
            remaining: 100000000
          }
        },
        dailyLimits: {
          requests: {
            allocated: 50000, // 50K daily requests
            used: 0,
            remaining: 50000
          },
          tokens: {
            allocated: 5000000, // 5M daily tokens
            used: 0,
            remaining: 5000000
          }
        },
        currentPeriod: {
          month: new Date().getMonth() + 1,
          year: new Date().getFullYear(),
          startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
          endDate: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0)
        }
      });

      await quota.save();

      logger.info('[QuotaService] Created new university quota');

      return quota;

    } catch (error) {
      logger.error('[QuotaService] Error ensuring university quota:', error);
      throw error;
    }
  }

  /**
   * Update quota usage based on API call
   */
  static async updateUsage(userId, tokensUsed, cost, modelTier, department, modelName) {
    try {
      // Create or update UniversityUsage record
      const usage = new UniversityUsage({
        userId: userId,
        department: department,
        modelName: modelName,
        requests: 1,
        tokens: tokensUsed,
        totalCost: cost,
        modelTier: modelTier,
        timestamp: new Date()
      });

      await usage.save();

      // Update user quota
      const userQuota = await UniversityQuota.findOne({
        level: 'user',
        userId: userId,
        isActive: true
      });

      if (userQuota) {
        await userQuota.consumeQuota(tokensUsed, cost, modelTier);
      }

      // Update department quota
      const departmentQuota = await UniversityQuota.findOne({
        level: 'department',
        department: department,
        isActive: true
      });

      if (departmentQuota) {
        await departmentQuota.consumeQuota(tokensUsed, cost, modelTier);
      }

      logger.info(`[QuotaService] Updated usage for user ${userId}: ${tokensUsed} tokens, $${cost}`);

    } catch (error) {
      logger.error('[QuotaService] Error updating usage:', error);
      throw error;
    }
  }

  /**
   * Get quota summary for user
   */
  static async getUserQuotaSummary(userId) {
    try {
      const userQuota = await UniversityQuota.findOne({
        level: 'user',
        userId: userId,
        isActive: true
      }).lean();

      if (!userQuota) {
        return null;
      }

      const currentMonth = new Date();
      currentMonth.setDate(1);
      currentMonth.setHours(0, 0, 0, 0);

      const usage = await UniversityUsage.aggregate([
        {
          $match: {
            userId: new mongoose.Types.ObjectId(userId),
            timestamp: { $gte: currentMonth }
          }
        },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: '$requests' },
            totalTokens: { $sum: '$tokens' },
            totalCost: { $sum: '$totalCost' },
            uniqueModels: { $addToSet: '$modelName' }
          }
        }
      ]);

      const usageData = usage[0] || {
        totalRequests: 0,
        totalTokens: 0,
        totalCost: 0,
        uniqueModels: []
      };

      return {
        userQuota,
        usage: usageData,
        utilization: {
          premiumUtilization: userQuota.monthlyQuotas.premium.allocated > 0
            ? (usageData.totalCost / userQuota.monthlyQuotas.premium.allocated) * 100
            : 0,
          tokenUtilization: userQuota.monthlyQuotas.tokens.allocated > 0
            ? (usageData.totalTokens / userQuota.monthlyQuotas.tokens.allocated) * 100
            : 0,
          dailyRequestsUtilization: userQuota.dailyLimits.requests.allocated > 0
            ? (userQuota.dailyLimits.requests.used / userQuota.dailyLimits.requests.allocated) * 100
            : 0,
          dailyTokensUtilization: userQuota.dailyLimits.tokens.allocated > 0
            ? (userQuota.dailyLimits.tokens.used / userQuota.dailyLimits.tokens.allocated) * 100
            : 0
        }
      };

    } catch (error) {
      logger.error('[QuotaService] Error getting user quota summary:', error);
      throw error;
    }
  }

  /**
   * Get department quota summary
   */
  static async getDepartmentQuotaSummary(department) {
    try {
      const departmentQuota = await UniversityQuota.findOne({
        level: 'department',
        department: department,
        isActive: true
      }).lean();

      if (!departmentQuota) {
        return null;
      }

      const currentMonth = new Date();
      currentMonth.setDate(1);
      currentMonth.setHours(0, 0, 0, 0);

      const usage = await UniversityUsage.aggregate([
        {
          $match: {
            department: department,
            timestamp: { $gte: currentMonth }
          }
        },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: '$requests' },
            totalTokens: { $sum: '$tokens' },
            totalCost: { $sum: '$totalCost' },
            uniqueUsers: { $addToSet: '$userId' },
            uniqueModels: { $addToSet: '$modelName' }
          }
        }
      ]);

      const usageData = usage[0] || {
        totalRequests: 0,
        totalTokens: 0,
        totalCost: 0,
        uniqueUsers: [],
        uniqueModels: []
      };

      return {
        departmentQuota,
        usage: usageData,
        utilization: {
          premiumUtilization: departmentQuota.monthlyQuotas.premium.allocated > 0
            ? (usageData.totalCost / departmentQuota.monthlyQuotas.premium.allocated) * 100
            : 0,
          tokenUtilization: departmentQuota.monthlyQuotas.tokens.allocated > 0
            ? (usageData.totalTokens / departmentQuota.monthlyQuotas.tokens.allocated) * 100
            : 0
        }
      };

    } catch (error) {
      logger.error('[QuotaService] Error getting department quota summary:', error);
      throw error;
    }
  }

  /**
   * Get university quota summary
   */
  static async getUniversityQuotaSummary() {
    try {
      const universityQuota = await UniversityQuota.findOne({
        level: 'university',
        isActive: true
      }).lean();

      if (!universityQuota) {
        return null;
      }

      const currentMonth = new Date();
      currentMonth.setDate(1);
      currentMonth.setHours(0, 0, 0, 0);

      const usage = await UniversityUsage.aggregate([
        {
          $match: {
            timestamp: { $gte: currentMonth }
          }
        },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: '$requests' },
            totalTokens: { $sum: '$tokens' },
            totalCost: { $sum: '$totalCost' },
            uniqueDepartments: { $addToSet: '$department' },
            uniqueUsers: { $addToSet: '$userId' },
            uniqueModels: { $addToSet: '$modelName' }
          }
        }
      ]);

      const usageData = usage[0] || {
        totalRequests: 0,
        totalTokens: 0,
        totalCost: 0,
        uniqueDepartments: [],
        uniqueUsers: [],
        uniqueModels: []
      };

      return {
        universityQuota,
        usage: usageData,
        utilization: {
          premiumUtilization: universityQuota.monthlyQuotas.premium.allocated > 0
            ? (usageData.totalCost / universityQuota.monthlyQuotas.premium.allocated) * 100
            : 0,
          tokenUtilization: universityQuota.monthlyQuotas.tokens.allocated > 0
            ? (usageData.totalTokens / universityQuota.monthlyQuotas.tokens.allocated) * 100
            : 0
        }
      };

    } catch (error) {
      logger.error('[QuotaService] Error getting university quota summary:', error);
      throw error;
    }
  }

  /**
   * Check if user can make request
   */
  static async checkUserQuota(userId, tokensNeeded = 0, cost = 0, modelTier = 'cost-optimized') {
    try {
      const userQuota = await UniversityQuota.findOne({
        level: 'user',
        userId: userId,
        isActive: true
      });

      if (!userQuota) {
        return {
          allowed: false,
          reason: 'quota_not_found'
        };
      }

      return userQuota.canMakeRequest(tokensNeeded, cost, modelTier);

    } catch (error) {
      logger.error('[QuotaService] Error checking user quota:', error);
      return {
        allowed: false,
        reason: 'error_checking_quota'
      };
    }
  }

  /**
   * Reset monthly quotas for all users
   */
  static async resetMonthlyQuotas() {
    try {
      const result = await UniversityQuota.resetMonthlyQuotas();

      logger.info(`[QuotaService] Reset monthly quotas for ${result.modifiedCount} records`);

      return result;

    } catch (error) {
      logger.error('[QuotaService] Error resetting monthly quotas:', error);
      throw error;
    }
  }

  /**
   * Check and trigger quota alerts
   */
  static async checkQuotaAlerts() {
    try {
      const userQuotas = await UniversityQuota.find({
        level: 'user',
        isActive: true,
        'alerts.enabled': true
      });

      const alerts = [];
      const now = new Date();

      for (const quota of userQuotas) {
        // Check premium quota alerts
        const premiumUtilization = quota.monthlyQuotas.premium.allocated > 0
          ? (quota.monthlyQuotas.premium.used / quota.monthlyQuotas.premium.allocated) * 100
          : 0;

        if (premiumUtilization >= quota.alerts.thresholds.critical &&
            (!quota.alerts.lastCriticalAlert ||
             new Date(quota.alerts.lastCriticalAlert).getMonth() !== now.getMonth())) {
          alerts.push({
            userId: quota.userId,
            type: 'critical',
            quotaType: 'premium',
            utilization: premiumUtilization,
            message: `Critical: Premium budget at ${premiumUtilization.toFixed(1)}% utilization`
          });
          quota.alerts.lastCriticalAlert = now;
        } else if (premiumUtilization >= quota.alerts.thresholds.warning &&
                   (!quota.alerts.lastWarningAlert ||
                    new Date(quota.alerts.lastWarningAlert).getDate() !== now.getDate())) {
          alerts.push({
            userId: quota.userId,
            type: 'warning',
            quotaType: 'premium',
            utilization: premiumUtilization,
            message: `Warning: Premium budget at ${premiumUtilization.toFixed(1)}% utilization`
          });
          quota.alerts.lastWarningAlert = now;
        }

        // Check token quota alerts
        const tokenUtilization = quota.monthlyQuotas.tokens.allocated > 0
          ? (quota.monthlyQuotas.tokens.used / quota.monthlyQuotas.tokens.allocated) * 100
          : 0;

        if (tokenUtilization >= quota.alerts.thresholds.critical &&
            (!quota.alerts.lastCriticalAlert ||
             new Date(quota.alerts.lastCriticalAlert).getMonth() !== now.getMonth())) {
          alerts.push({
            userId: quota.userId,
            type: 'critical',
            quotaType: 'tokens',
            utilization: tokenUtilization,
            message: `Critical: Token quota at ${tokenUtilization.toFixed(1)}% utilization`
          });
          quota.alerts.lastCriticalAlert = now;
        } else if (tokenUtilization >= quota.alerts.thresholds.warning &&
                   (!quota.alerts.lastWarningAlert ||
                    new Date(quota.alerts.lastWarningAlert).getDate() !== now.getDate())) {
          alerts.push({
            userId: quota.userId,
            type: 'warning',
            quotaType: 'tokens',
            utilization: tokenUtilization,
            message: `Warning: Token quota at ${tokenUtilization.toFixed(1)}% utilization`
          });
          quota.alerts.lastWarningAlert = now;
        }

        if (alerts.filter(a => a.userId === quota.userId).length > 0) {
          await quota.save();
        }
      }

      return alerts;

    } catch (error) {
      logger.error('[QuotaService] Error checking quota alerts:', error);
      throw error;
    }
  }
}

module.exports = QuotaService;