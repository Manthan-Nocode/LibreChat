const express = require('express');
const router = express.Router();
const { UniversityQuota, UniversityUsage } = require('../../models/university');
const mongoose = require('mongoose');
const { logger } = require('@librechat/data-schemas');
const { requireAuth } = require('../../server/middleware/unifiedAuth');
const requireJwtAuth = requireAuth();
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');

/**
 * @route GET /university/quota/university
 * @desc Get university-wide quota information
 * @access University Admin
 */
router.get('/university', requireJwtAuth, checkAdminOrHigher, async (req, res, next) => {
  try {
    const { timeframe = 'monthly' } = req.query;

    // Get university-level quota
    const universityQuota = await UniversityQuota.findOne({
      level: 'university',
      isActive: true
    }).lean();

    if (!universityQuota) {
      return res.status(404).json({
        success: false,
        message: 'University quota not found'
      });
    }

    // Calculate actual usage from all departments
    const usageAggregation = await UniversityUsage.aggregate([
      {
        $match: {
          timestamp: {
            $gte: timeframe === 'monthly'
              ? new Date(new Date().getFullYear(), new Date().getMonth(), 1)
              : new Date(new Date().getFullYear(), 0, 1)
          }
        }
      },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: '$requests' },
          totalTokens: { $sum: '$tokens' },
          totalCost: { $sum: '$totalCost' },
          uniqueDepartments: { $addToSet: '$department' },
          uniqueUsers: { $addToSet: '$userId' }
        }
      }
    ]);

    const usage = usageAggregation[0] || {
      totalRequests: 0,
      totalTokens: 0,
      totalCost: 0,
      uniqueDepartments: [],
      uniqueUsers: []
    };

    // Get department breakdown
    const departmentBreakdown = await UniversityUsage.aggregate([
      {
        $match: {
          timestamp: {
            $gte: timeframe === 'monthly'
              ? new Date(new Date().getFullYear(), new Date().getMonth(), 1)
              : new Date(new Date().getFullYear(), 0, 1)
          }
        }
      },
      {
        $group: {
          _id: '$department',
          requests: { $sum: '$requests' },
          tokens: { $sum: '$tokens' },
          cost: { $sum: '$totalCost' },
          users: { $addToSet: '$userId' }
        }
      },
      {
        $project: {
          department: '$_id',
          requests: 1,
          tokens: 1,
          cost: 1,
          userCount: { $size: '$users' },
          _id: 0
        }
      }
    ]);

    const response = {
      success: true,
      level: 'university',
      timeframe,
      quota: {
        monthlyQuotas: universityQuota.monthlyQuotas,
        dailyLimits: universityQuota.dailyLimits
      },
      usage: {
        totalRequests: usage.totalRequests,
        totalTokens: usage.totalTokens,
        totalCost: usage.totalCost,
        uniqueDepartments: usage.uniqueDepartments.length,
        uniqueUsers: usage.uniqueUsers.length
      },
      departmentBreakdown,
      utilization: {
        premiumUtilization: universityQuota.monthlyQuotas.premium.allocated > 0
          ? (usage.totalCost / universityQuota.monthlyQuotas.premium.allocated) * 100
          : 0,
        tokenUtilization: universityQuota.monthlyQuotas.tokens.allocated > 0
          ? (usage.totalTokens / universityQuota.monthlyQuotas.tokens.allocated) * 100
          : 0
      },
      alerts: universityQuota.alerts,
      lastUpdated: universityQuota.lastUpdated
    };

    res.json(response);

  } catch (error) {
    logger.error('[UniversityQuota] Error fetching university quota:', error);
    next(error);
  }
});

/**
 * @route GET /university/quota/department/:department
 * @desc Get department-level quota information
 * @access University Admin, Department Admin
 */
router.get('/department/:department', requireJwtAuth, async (req, res, next) => {
  try {
    const { department } = req.params;
    const { timeframe = 'monthly' } = req.query;

    // Get department-level quota
    const departmentQuota = await UniversityQuota.findOne({
      level: 'department',
      department: department,
      isActive: true
    }).lean();

    if (!departmentQuota) {
      return res.status(404).json({
        success: false,
        message: 'Department quota not found'
      });
    }

    // Calculate actual usage for this department
    const usageAggregation = await UniversityUsage.aggregate([
      {
        $match: {
          department: department,
          timestamp: {
            $gte: timeframe === 'monthly'
              ? new Date(new Date().getFullYear(), new Date().getMonth(), 1)
              : new Date(new Date().getFullYear(), 0, 1)
          }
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

    const usage = usageAggregation[0] || {
      totalRequests: 0,
      totalTokens: 0,
      totalCost: 0,
      uniqueUsers: [],
      uniqueModels: []
    };

    // Get user breakdown within department
    const userBreakdown = await UniversityUsage.aggregate([
      {
        $match: {
          department: department,
          timestamp: {
            $gte: timeframe === 'monthly'
              ? new Date(new Date().getFullYear(), new Date().getMonth(), 1)
              : new Date(new Date().getFullYear(), 0, 1)
          }
        }
      },
      {
        $group: {
          _id: '$userId',
          requests: { $sum: '$requests' },
          tokens: { $sum: '$tokens' },
          cost: { $sum: '$totalCost' },
          lastUsed: { $max: '$timestamp' }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'userInfo'
        }
      },
      {
        $project: {
          userId: '$_id',
          username: { $arrayElemAt: ['$userInfo.username', 0] },
          email: { $arrayElemAt: ['$userInfo.email', 0] },
          requests: 1,
          tokens: 1,
          cost: 1,
          lastUsed: 1,
          _id: 0
        }
      }
    ]);

    const response = {
      success: true,
      level: 'department',
      department,
      timeframe,
      quota: {
        monthlyQuotas: departmentQuota.monthlyQuotas,
        dailyLimits: departmentQuota.dailyLimits,
        userRole: departmentQuota.userRole
      },
      usage: {
        totalRequests: usage.totalRequests,
        totalTokens: usage.totalTokens,
        totalCost: usage.totalCost,
        uniqueUsers: usage.uniqueUsers.length,
        uniqueModels: usage.uniqueModels.length
      },
      userBreakdown,
      utilization: {
        premiumUtilization: departmentQuota.monthlyQuotas.premium.allocated > 0
          ? (usage.totalCost / departmentQuota.monthlyQuotas.premium.allocated) * 100
          : 0,
        tokenUtilization: departmentQuota.monthlyQuotas.tokens.allocated > 0
          ? (usage.totalTokens / departmentQuota.monthlyQuotas.tokens.allocated) * 100
          : 0
      },
      alerts: departmentQuota.alerts,
      lastUpdated: departmentQuota.lastUpdated
    };

    res.json(response);

  } catch (error) {
    logger.error('[UniversityQuota] Error fetching department quota:', error);
    next(error);
  }
});

/**
 * @route GET /university/quota/user/:userId
 * @desc Get user-level quota information
 * @access User themselves, University Admin, Department Admin
 */
router.get('/user/:userId', requireJwtAuth, async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { timeframe = 'monthly' } = req.query;

    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID'
      });
    }

    // Get user-level quota
    const userQuota = await UniversityQuota.findOne({
      level: 'user',
      userId: userId,
      isActive: true
    }).lean();

    if (!userQuota) {
      return res.status(404).json({
        success: false,
        message: 'User quota not found'
      });
    }

    // Calculate actual usage for this user
    const usageAggregation = await UniversityUsage.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          timestamp: {
            $gte: timeframe === 'monthly'
              ? new Date(new Date().getFullYear(), new Date().getMonth(), 1)
              : new Date(new Date().getFullYear(), 0, 1)
          }
        }
      },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: '$requests' },
          totalTokens: { $sum: '$tokens' },
          totalCost: { $sum: '$totalCost' },
          uniqueModels: { $addToSet: '$modelName' },
          firstUsed: { $min: '$timestamp' },
          lastUsed: { $max: '$timestamp' }
        }
      }
    ]);

    const usage = usageAggregation[0] || {
      totalRequests: 0,
      totalTokens: 0,
      totalCost: 0,
      uniqueModels: [],
      firstUsed: null,
      lastUsed: null
    };

    // Get model usage breakdown
    const modelBreakdown = await UniversityUsage.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          timestamp: {
            $gte: timeframe === 'monthly'
              ? new Date(new Date().getFullYear(), new Date().getMonth(), 1)
              : new Date(new Date().getFullYear(), 0, 1)
          }
        }
      },
      {
        $group: {
          _id: '$modelName',
          requests: { $sum: '$requests' },
          tokens: { $sum: '$tokens' },
          cost: { $sum: '$totalCost' },
          avgResponseTime: { $avg: '$responseTime' }
        }
      },
      {
        $project: {
          model: '$_id',
          requests: 1,
          tokens: 1,
          cost: 1,
          avgResponseTime: { $round: ['$avgResponseTime', 2] },
          _id: 0
        }
      }
    ]);

    const response = {
      success: true,
      level: 'user',
      userId,
      timeframe,
      quota: {
        monthlyQuotas: userQuota.monthlyQuotas,
        dailyLimits: userQuota.dailyLimits,
        department: userQuota.department,
        userRole: userQuota.userRole
      },
      usage: {
        totalRequests: usage.totalRequests,
        totalTokens: usage.totalTokens,
        totalCost: usage.totalCost,
        uniqueModels: usage.uniqueModels.length,
        firstUsed: usage.firstUsed,
        lastUsed: usage.lastUsed
      },
      modelBreakdown,
      utilization: {
        premiumUtilization: userQuota.monthlyQuotas.premium.allocated > 0
          ? (usage.totalCost / userQuota.monthlyQuotas.premium.allocated) * 100
          : 0,
        tokenUtilization: userQuota.monthlyQuotas.tokens.allocated > 0
          ? (usage.totalTokens / userQuota.monthlyQuotas.tokens.allocated) * 100
          : 0
      },
      dailyUtilization: {
        requestsUtilization: userQuota.dailyLimits.requests.allocated > 0
          ? (userQuota.dailyLimits.requests.used / userQuota.dailyLimits.requests.allocated) * 100
          : 0,
        tokensUtilization: userQuota.dailyLimits.tokens.allocated > 0
          ? (userQuota.dailyLimits.tokens.used / userQuota.dailyLimits.tokens.allocated) * 100
          : 0
      },
      alerts: userQuota.alerts,
      overrides: userQuota.overrides,
      lastUpdated: userQuota.lastUpdated
    };

    res.json(response);

  } catch (error) {
    logger.error('[UniversityQuota] Error fetching user quota:', error);
    next(error);
  }
});

/**
 * @route GET /university/quota/user
 * @desc Get current user's quota information
 * @access Authenticated users
 */
router.get('/user', requireJwtAuth, async (req, res, next) => {
  try {
    const { timeframe = 'monthly' } = req.query;
    const userId = req.user.id;

    // Get user-level quota for current user
    const userQuota = await UniversityQuota.findOne({
      level: 'user',
      userId: userId,
      isActive: true
    }).lean();

    if (!userQuota) {
      return res.status(404).json({
        success: false,
        message: 'User quota not found. Please contact your administrator.'
      });
    }

    // Calculate actual usage for this user
    const usageAggregation = await UniversityUsage.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          timestamp: {
            $gte: timeframe === 'monthly'
              ? new Date(new Date().getFullYear(), new Date().getMonth(), 1)
              : new Date(new Date().getFullYear(), 0, 1)
          }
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

    const usage = usageAggregation[0] || {
      totalRequests: 0,
      totalTokens: 0,
      totalCost: 0,
      uniqueModels: []
    };

    const response = {
      success: true,
      level: 'user',
      timeframe,
      quota: {
        monthlyQuotas: userQuota.monthlyQuotas,
        dailyLimits: userQuota.dailyLimits,
        department: userQuota.department,
        userRole: userQuota.userRole
      },
      usage: {
        totalRequests: usage.totalRequests,
        totalTokens: usage.totalTokens,
        totalCost: usage.totalCost,
        uniqueModels: usage.uniqueModels.length
      },
      utilization: {
        premiumUtilization: userQuota.monthlyQuotas.premium.allocated > 0
          ? (usage.totalCost / userQuota.monthlyQuotas.premium.allocated) * 100
          : 0,
        tokenUtilization: userQuota.monthlyQuotas.tokens.allocated > 0
          ? (usage.totalTokens / userQuota.monthlyQuotas.tokens.allocated) * 100
          : 0
      },
      dailyUtilization: {
        requestsUtilization: userQuota.dailyLimits.requests.allocated > 0
          ? (userQuota.dailyLimits.requests.used / userQuota.dailyLimits.requests.allocated) * 100
          : 0,
        tokensUtilization: userQuota.dailyLimits.tokens.allocated > 0
          ? (userQuota.dailyLimits.tokens.used / userQuota.dailyLimits.tokens.allocated) * 100
          : 0
      },
      alerts: userQuota.alerts,
      lastUpdated: userQuota.lastUpdated
    };

    res.json(response);

  } catch (error) {
    logger.error('[UniversityQuota] Error fetching user quota:', error);
    next(error);
  }
});

/**
 * @route POST /university/quota/check
 * @desc Check if user can make a request based on quota limits
 * @access Authenticated users
 */
router.post('/check', requireJwtAuth, async (req, res, next) => {
  try {
    const { tokensNeeded = 0, cost = 0, modelTier = 'cost-optimized' } = req.body;
    const userId = req.user.id;

    // Get user quota
    const userQuota = await UniversityQuota.findOne({
      level: 'user',
      userId: userId,
      isActive: true
    });

    if (!userQuota) {
      return res.json({
        allowed: false,
        reason: 'quota_not_found'
      });
    }

    // Check if request is allowed
    const checkResult = userQuota.canMakeRequest(tokensNeeded, cost, modelTier);

    // Log quota check for audit (commented out for now)
    // TODO: Add audit logging service
    // await AuditService.logAction({
    //   userId: userId,
    //   action: 'QUOTA_CHECK',
    //   resourceType: 'QUOTA',
    //   resourceId: userId,
    //   details: {
    //     tokensNeeded,
    //     cost,
    //     modelTier,
    //     allowed: checkResult.allowed,
    //     reason: checkResult.reason
    //   },
    //   req
    // });

    res.json(checkResult);

  } catch (error) {
    logger.error('[UniversityQuota] Error checking quota:', error);
    next(error);
  }
});

/**
 * @route GET /university/quota/departments
 * @desc Get quota information for all departments
 * @access University Admin
 */
router.get('/departments', requireJwtAuth, checkAdminOrHigher, async (req, res, next) => {
  try {
    const { timeframe = 'monthly' } = req.query;

    // Get all department quotas
    const departmentQuotas = await UniversityQuota.find({
      level: 'department',
      isActive: true
    }).lean();

    // Get usage data for all departments
    const usageData = await UniversityUsage.aggregate([
      {
        $match: {
          timestamp: {
            $gte: timeframe === 'monthly'
              ? new Date(new Date().getFullYear(), new Date().getMonth(), 1)
              : new Date(new Date().getFullYear(), 0, 1)
          }
        }
      },
      {
        $group: {
          _id: '$department',
          totalRequests: { $sum: '$requests' },
          totalTokens: { $sum: '$tokens' },
          totalCost: { $sum: '$totalCost' },
          uniqueUsers: { $addToSet: '$userId' }
        }
      }
    ]);

    // Create usage map for quick lookup
    const usageMap = {};
    usageData.forEach(usage => {
      usageMap[usage._id] = usage;
    });

    // Combine quota and usage data
    const departments = departmentQuotas.map(quota => {
      const usage = usageMap[quota.department] || {
        totalRequests: 0,
        totalTokens: 0,
        totalCost: 0,
        uniqueUsers: []
      };

      return {
        department: quota.department,
        userRole: quota.userRole,
        quota: {
          monthlyQuotas: quota.monthlyQuotas,
          dailyLimits: quota.dailyLimits
        },
        usage: {
          totalRequests: usage.totalRequests,
          totalTokens: usage.totalTokens,
          totalCost: usage.totalCost,
          uniqueUsers: usage.uniqueUsers.length
        },
        utilization: {
          premiumUtilization: quota.monthlyQuotas.premium.allocated > 0
            ? (usage.totalCost / quota.monthlyQuotas.premium.allocated) * 100
            : 0,
          tokenUtilization: quota.monthlyQuotas.tokens.allocated > 0
            ? (usage.totalTokens / quota.monthlyQuotas.tokens.allocated) * 100
            : 0
        },
        alerts: quota.alerts,
        lastUpdated: quota.lastUpdated
      };
    });

    res.json({
      success: true,
      timeframe,
      departments,
      totalDepartments: departments.length
    });

  } catch (error) {
    logger.error('[UniversityQuota] Error fetching department quotas:', error);
    next(error);
  }
});

module.exports = router;