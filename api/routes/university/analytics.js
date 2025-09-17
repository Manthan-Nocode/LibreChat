const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const { User } = require('../../db/models');
const { UniversityUsage } = require('../../models/university');
const { UniversityBudget } = require('../../models/university');
const APIUsageLog = require('../../models/APIUsageLog');
const AuditService = require('../../services/AuditService');
const { logger } = require('@librechat/data-schemas');

const router = express.Router();

// Apply authentication and admin check to all routes
router.use(requireJwtAuth);
router.use(checkAdminOrHigher);

// ============================================
// ANALYTICS OVERVIEW
// ============================================

/**
 * GET /api/university/analytics/overview - Get analytics overview
 */
router.get('/overview', async (req, res) => {
  try {
    const { timeframe = '24h' } = req.query;
    
    // Calculate date range
    let startDate = new Date();
    switch (timeframe) {
      case '1h':
        startDate.setHours(startDate.getHours() - 1);
        break;
      case '24h':
        startDate.setDate(startDate.getDate() - 1);
        break;
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      default:
        startDate.setDate(startDate.getDate() - 1);
    }

    // Get comprehensive analytics data
    const [
      userStats,
      usageStats,
      budgetStats,
      apiStats,
      departmentStats,
      hourlyUsage
    ] = await Promise.all([
      // User statistics
      Promise.all([
        User.countDocuments(),
        User.countDocuments({ disabled: false }),
        User.countDocuments({ createdAt: { $gte: startDate } }),
        UniversityUsage.distinct('userId', { requestTime: { $gte: startDate } })
      ]),
      
      // Usage statistics
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: 1 },
            totalTokens: { $sum: '$tokensUsed.total' },
            totalCost: { $sum: '$cost.total' },
            averageResponseTime: { $avg: '$responseTime' }
          }
        }
      ]),
      
      // Budget statistics
      UniversityBudget.aggregate([
        {
          $group: {
            _id: null,
            totalBudget: { $sum: '$totalBudget' },
            totalSpent: { $sum: '$totalSpent' },
            totalRemaining: { $sum: '$remainingBudget' },
            departmentCount: { $sum: 1 }
          }
        }
      ]),
      
      // API statistics
      APIUsageLog.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: null,
            totalApiCalls: { $sum: 1 },
            successfulCalls: { $sum: { $cond: ['$success', 1, 0] } },
            errorRate: { $avg: { $cond: ['$success', 0, 1] } },
            averageResponseTime: { $avg: '$responseTime' },
            uniqueEndpoints: { $addToSet: { endpoint: '$endpoint', method: '$method' } }
          }
        }
      ]),
      
      // Department statistics
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: '$department',
            requests: { $sum: 1 },
            cost: { $sum: '$cost.total' },
            tokens: { $sum: '$tokensUsed.total' },
            users: { $addToSet: '$userId' }
          }
        },
        {
          $project: {
            department: '$_id',
            requests: 1,
            cost: 1,
            tokens: 1,
            uniqueUsers: { $size: '$users' }
          }
        },
        { $sort: { requests: -1 } },
        { $limit: 10 }
      ]),
      
      // Hourly usage pattern
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: { $hour: '$requestTime' },
            requests: { $sum: 1 },
            cost: { $sum: '$cost.total' }
          }
        },
        { $sort: { '_id': 1 } }
      ])
    ]);

    // Calculate peak hours
    const hourlyData = hourlyUsage.reduce((acc, item) => {
      acc[item._id] = item.requests;
      return acc;
    }, {});

    const peakHours = Object.entries(hourlyData)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 3)
      .map(([hour]) => `${hour}:00`);

    // Calculate trends
    const previousStartDate = new Date(startDate);
    if (timeframe === '24h') {
      previousStartDate.setDate(previousStartDate.getDate() - 1);
    } else if (timeframe === '7d') {
      previousStartDate.setDate(previousStartDate.getDate() - 7);
    } else {
      previousStartDate.setDate(previousStartDate.getDate() - 30);
    }

    const previousStats = await UniversityUsage.aggregate([
      { $match: { requestTime: { $gte: previousStartDate, $lt: startDate } } },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          totalCost: { $sum: '$cost.total' }
        }
      }
    ]);

    const currentRequests = usageStats[0]?.totalRequests || 0;
    const previousRequests = previousStats[0]?.totalRequests || 0;
    const requestTrend = previousRequests > 0 ? 
      ((currentRequests - previousRequests) / previousRequests * 100) : 0;

    const currentCost = usageStats[0]?.totalCost || 0;
    const previousCost = previousStats[0]?.totalCost || 0;
    const costTrend = previousCost > 0 ? 
      ((currentCost - previousCost) / previousCost * 100) : 0;

    res.json({
      success: true,
      data: {
        users: {
          total: userStats[0],
          active: userStats[1],
          new: userStats[2],
          activeRecent: userStats[3].length
        },
        usage: {
          totalRequests: usageStats[0]?.totalRequests || 0,
          totalTokens: usageStats[0]?.totalTokens || 0,
          totalCost: usageStats[0]?.totalCost || 0,
          averageResponseTime: Math.round(usageStats[0]?.averageResponseTime || 0),
          requestTrend: Math.round(requestTrend),
          costTrend: Math.round(costTrend)
        },
        budget: {
          totalBudget: budgetStats[0]?.totalBudget || 0,
          totalSpent: budgetStats[0]?.totalSpent || 0,
          totalRemaining: budgetStats[0]?.totalRemaining || 0,
          utilization: budgetStats[0]?.totalBudget > 0 ? 
            Math.round((budgetStats[0]?.totalSpent / budgetStats[0]?.totalBudget) * 100) : 0
        },
        api: {
          totalCalls: apiStats[0]?.totalApiCalls || 0,
          successRate: apiStats[0]?.totalApiCalls > 0 ? 
            Math.round((apiStats[0]?.successfulCalls / apiStats[0]?.totalApiCalls) * 100) : 100,
          errorRate: Math.round((apiStats[0]?.errorRate || 0) * 100),
          averageResponseTime: Math.round(apiStats[0]?.averageResponseTime || 0),
          uniqueEndpoints: apiStats[0]?.uniqueEndpoints?.length || 0
        },
        departments: departmentStats,
        peakHours,
        hourlyPattern: hourlyUsage,
        timeframe
      }
    });

  } catch (error) {
    logger.error('[Analytics] Get overview error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get analytics overview'
    });
  }
});

// ============================================
// USAGE ANALYTICS
// ============================================

/**
 * GET /api/university/analytics/usage - Get detailed usage analytics
 */
router.get('/usage', async (req, res) => {
  try {
    const { timeframe = '24h', granularity = 'hour' } = req.query;
    
    // Calculate date range
    let startDate = new Date();
    switch (timeframe) {
      case '1h':
        startDate.setHours(startDate.getHours() - 1);
        break;
      case '24h':
        startDate.setDate(startDate.getDate() - 1);
        break;
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      default:
        startDate.setDate(startDate.getDate() - 1);
    }

    // Get usage data with granularity
    let groupBy;
    switch (granularity) {
      case 'hour':
        groupBy = {
          year: { $year: '$requestTime' },
          month: { $month: '$requestTime' },
          day: { $dayOfMonth: '$requestTime' },
          hour: { $hour: '$requestTime' }
        };
        break;
      case 'day':
        groupBy = {
          year: { $year: '$requestTime' },
          month: { $month: '$requestTime' },
          day: { $dayOfMonth: '$requestTime' }
        };
        break;
      case 'week':
        groupBy = {
          year: { $year: '$requestTime' },
          week: { $week: '$requestTime' }
        };
        break;
      default:
        groupBy = {
          year: { $year: '$requestTime' },
          month: { $month: '$requestTime' },
          day: { $dayOfMonth: '$requestTime' },
          hour: { $hour: '$requestTime' }
        };
    }

    const usageData = await UniversityUsage.aggregate([
      { $match: { requestTime: { $gte: startDate } } },
      {
        $group: {
          _id: groupBy,
          requests: { $sum: 1 },
          tokens: { $sum: '$tokensUsed.total' },
          cost: { $sum: '$cost.total' },
          users: { $addToSet: '$userId' },
          averageResponseTime: { $avg: '$responseTime' }
        }
      },
      {
        $project: {
          period: '$_id',
          requests: 1,
          tokens: 1,
          cost: 1,
          uniqueUsers: { $size: '$users' },
          averageResponseTime: { $round: ['$averageResponseTime', 2] }
        }
      },
      { $sort: { period: 1 } }
    ]);

    // Get usage by category
    const categoryUsage = await UniversityUsage.aggregate([
      { $match: { requestTime: { $gte: startDate } } },
      {
        $group: {
          _id: '$modelTier',
          requests: { $sum: 1 },
          tokens: { $sum: '$tokensUsed.total' },
          cost: { $sum: '$cost.total' }
        }
      },
      { $sort: { cost: -1 } }
    ]);

    // Get top users
    const topUsers = await UniversityUsage.aggregate([
      { $match: { requestTime: { $gte: startDate } } },
      {
        $group: {
          _id: '$userId',
          requests: { $sum: 1 },
          tokens: { $sum: '$tokensUsed.total' },
          cost: { $sum: '$cost.total' },
          lastActivity: { $max: '$requestTime' }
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
      { $unwind: '$userInfo' },
      {
        $project: {
          userId: '$_id',
          name: '$userInfo.name',
          email: '$userInfo.email',
          department: '$userInfo.department',
          requests: 1,
          tokens: 1,
          cost: 1,
          lastActivity: 1
        }
      },
      { $sort: { cost: -1 } },
      { $limit: 10 }
    ]);

    res.json({
      success: true,
      data: {
        timeline: usageData,
        categoryUsage,
        topUsers,
        timeframe,
        granularity
      }
    });

  } catch (error) {
    logger.error('[Analytics] Get usage error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get usage analytics'
    });
  }
});

// ============================================
// COST ANALYTICS
// ============================================

/**
 * GET /api/university/analytics/cost - Get cost analytics
 */
router.get('/cost', async (req, res) => {
  try {
    const { timeframe = '24h' } = req.query;
    
    // Calculate date range
    let startDate = new Date();
    switch (timeframe) {
      case '1h':
        startDate.setHours(startDate.getHours() - 1);
        break;
      case '24h':
        startDate.setDate(startDate.getDate() - 1);
        break;
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      default:
        startDate.setDate(startDate.getDate() - 1);
    }

    // Get cost analysis
    const [
      totalCost,
      costByDepartment,
      costByModel,
      costTrend,
      budgetUtilization
    ] = await Promise.all([
      // Total cost
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: null,
            totalCost: { $sum: '$cost.total' },
            averageCostPerRequest: { $avg: '$cost.total' },
            requestCount: { $sum: 1 }
          }
        }
      ]),
      
      // Cost by department
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: '$department',
            totalCost: { $sum: '$cost.total' },
            requests: { $sum: 1 },
            tokens: { $sum: '$tokensUsed.total' }
          }
        },
        { $sort: { totalCost: -1 } }
      ]),
      
      // Cost by model
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: '$model',
            totalCost: { $sum: '$cost.total' },
            requests: { $sum: 1 },
            tokens: { $sum: '$tokensUsed.total' },
            averageCostPerToken: { $avg: { $divide: ['$cost.total', '$tokensUsed.total'] } }
          }
        },
        { $sort: { totalCost: -1 } }
      ]),
      
      // Cost trend (daily)
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: {
              year: { $year: '$requestTime' },
              month: { $month: '$requestTime' },
              day: { $dayOfMonth: '$requestTime' }
            },
            totalCost: { $sum: '$cost.total' },
            requests: { $sum: 1 }
          }
        },
        { $sort: { '_id': 1 } }
      ]),
      
      // Budget utilization
      UniversityBudget.find().lean()
    ]);

    // Calculate budget vs actual spending
    const budgetAnalysis = budgetUtilization.map(budget => {
      const departmentSpending = costByDepartment.find(d => d._id === budget.department);
      const spent = departmentSpending?.totalCost || 0;
      
      return {
        department: budget.department,
        budget: budget.totalBudget,
        spent,
        remaining: budget.totalBudget - spent,
        utilization: budget.totalBudget > 0 ? (spent / budget.totalBudget) * 100 : 0,
        status: spent > budget.totalBudget ? 'over' : 
                spent > budget.totalBudget * 0.8 ? 'warning' : 'healthy'
      };
    });

    // Calculate monthly projection
    const totalSpent = totalCost[0]?.totalCost || 0;
    const daysInPeriod = timeframe === '30d' ? 30 : 
                        timeframe === '7d' ? 7 : 1;
    const dailyAverage = totalSpent / daysInPeriod;
    const projectedMonthly = dailyAverage * 30;

    res.json({
      success: true,
      data: {
        summary: {
          totalCost: totalCost[0]?.totalCost || 0,
          averageCostPerRequest: totalCost[0]?.averageCostPerRequest || 0,
          totalRequests: totalCost[0]?.requestCount || 0,
          projectedMonthly,
          dailyAverage
        },
        byDepartment: costByDepartment,
        byModel: costByModel,
        trend: costTrend,
        budgetAnalysis,
        timeframe
      }
    });

  } catch (error) {
    logger.error('[Analytics] Get cost error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get cost analytics'
    });
  }
});

// ============================================
// PERFORMANCE ANALYTICS
// ============================================

/**
 * GET /api/university/analytics/performance - Get performance analytics
 */
router.get('/performance', async (req, res) => {
  try {
    const { timeframe = '24h' } = req.query;
    
    // Calculate date range
    let startDate = new Date();
    switch (timeframe) {
      case '1h':
        startDate.setHours(startDate.getHours() - 1);
        break;
      case '24h':
        startDate.setDate(startDate.getDate() - 1);
        break;
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      default:
        startDate.setDate(startDate.getDate() - 1);
    }

    // Get performance metrics
    const [
      responseTimeStats,
      errorStats,
      endpointPerformance,
      systemHealth
    ] = await Promise.all([
      // Response time statistics
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: null,
            averageResponseTime: { $avg: '$responseTime' },
            minResponseTime: { $min: '$responseTime' },
            maxResponseTime: { $max: '$responseTime' },
            p95ResponseTime: { $percentile: { input: '$responseTime', p: [0.95] } }
          }
        }
      ]),
      
      // Error statistics
      APIUsageLog.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: 1 },
            errorCount: { $sum: { $cond: ['$success', 0, 1] } },
            errorRate: { $avg: { $cond: ['$success', 0, 1] } }
          }
        }
      ]),
      
      // Endpoint performance
      APIUsageLog.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { endpoint: '$endpoint', method: '$method' },
            requests: { $sum: 1 },
            averageResponseTime: { $avg: '$responseTime' },
            errorCount: { $sum: { $cond: ['$success', 0, 1] } },
            p95ResponseTime: { $percentile: { input: '$responseTime', p: [0.95] } }
          }
        },
        { $sort: { averageResponseTime: -1 } },
        { $limit: 20 }
      ]),
      
      // System health (combined metrics)
      Promise.all([
        UniversityUsage.countDocuments({ requestTime: { $gte: startDate } }),
        APIUsageLog.countDocuments({ createdAt: { $gte: startDate } }),
        UniversityUsage.distinct('userId', { requestTime: { $gte: startDate } })
      ])
    ]);

    const [totalUsage, totalApiCalls, activeUsers] = systemHealth;

    // Calculate performance score
    const avgResponseTime = responseTimeStats[0]?.averageResponseTime || 0;
    const errorRate = errorStats[0]?.errorRate || 0;
    const performanceScore = Math.max(0, 100 - (avgResponseTime / 100) - (errorRate * 100));

    res.json({
      success: true,
      data: {
        responseTime: {
          average: Math.round(responseTimeStats[0]?.averageResponseTime || 0),
          minimum: Math.round(responseTimeStats[0]?.minResponseTime || 0),
          maximum: Math.round(responseTimeStats[0]?.maxResponseTime || 0),
          p95: Math.round(responseTimeStats[0]?.p95ResponseTime?.[0] || 0)
        },
        errors: {
          totalRequests: errorStats[0]?.totalRequests || 0,
          errorCount: errorStats[0]?.errorCount || 0,
          errorRate: Math.round((errorStats[0]?.errorRate || 0) * 100),
          successRate: Math.round(100 - (errorStats[0]?.errorRate || 0) * 100)
        },
        endpoints: endpointPerformance,
        health: {
          totalUsage,
          totalApiCalls,
          activeUsers: activeUsers.length,
          performanceScore: Math.round(performanceScore)
        },
        timeframe
      }
    });

  } catch (error) {
    logger.error('[Analytics] Get performance error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get performance analytics'
    });
  }
});

// ============================================
// DEPARTMENT ANALYTICS
// ============================================

/**
 * GET /api/university/analytics/departments - Get department analytics
 */
router.get('/departments', async (req, res) => {
  try {
    const { timeframe = '24h', departmentId } = req.query;

    // Calculate date range
    let startDate = new Date();
    switch (timeframe) {
      case '1h':
        startDate.setHours(startDate.getHours() - 1);
        break;
      case '24h':
        startDate.setDate(startDate.getDate() - 1);
        break;
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      default:
        startDate.setDate(startDate.getDate() - 1);
    }

    // Build query filter
    const matchQuery = { requestTime: { $gte: startDate } };
    if (departmentId) {
      matchQuery.department = departmentId;
    }

    // Get department analytics
    const [
      departmentStats,
      budgetStats,
      userStats,
      modelUsage,
      costAnalysis
    ] = await Promise.all([
      // Department performance statistics
      UniversityUsage.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: '$department',
            requests: { $sum: 1 },
            tokens: { $sum: '$tokensUsed.total' },
            cost: { $sum: '$cost.total' },
            users: { $addToSet: '$userId' },
            averageResponseTime: { $avg: '$responseTime' },
            lastActivity: { $max: '$requestTime' }
          }
        },
        {
          $project: {
            department: '$_id',
            requests: 1,
            tokens: 1,
            cost: 1,
            uniqueUsers: { $size: '$users' },
            averageResponseTime: { $round: ['$averageResponseTime', 2] },
            lastActivity: 1
          }
        },
        { $sort: { requests: -1 } }
      ]),

      // Budget statistics
      UniversityBudget.aggregate([
        { $match: departmentId ? { department: departmentId } : {} },
        {
          $group: {
            _id: '$department',
            totalBudget: { $sum: '$totalBudget' },
            totalSpent: { $sum: '$totalSpent' },
            remainingBudget: { $sum: '$remainingBudget' }
          }
        }
      ]),

      // User activity by department
      UniversityUsage.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: {
              department: '$department',
              userId: '$userId'
            },
            requests: { $sum: 1 },
            cost: { $sum: '$cost.total' }
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: '_id.userId',
            foreignField: '_id',
            as: 'userInfo'
          }
        },
        { $unwind: '$userInfo' },
        {
          $group: {
            _id: '$_id.department',
            users: {
              $push: {
                userId: '$_id.userId',
                name: '$userInfo.name',
                email: '$userInfo.email',
                requests: '$requests',
                cost: '$cost'
              }
            },
            totalUsers: { $sum: 1 }
          }
        },
        {
          $project: {
            department: '$_id',
            users: { $slice: ['$users', 5] }, // Top 5 users per department
            totalUsers: 1
          }
        }
      ]),

      // Model usage by department
      UniversityUsage.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: {
              department: '$department',
              model: '$model'
            },
            requests: { $sum: 1 },
            tokens: { $sum: '$tokensUsed.total' },
            cost: { $sum: '$cost.total' }
          }
        },
        {
          $group: {
            _id: '$_id.department',
            models: {
              $push: {
                model: '$_id.model',
                requests: '$requests',
                tokens: '$tokens',
                cost: '$cost'
              }
            },
            totalModels: { $sum: 1 }
          }
        },
        {
          $project: {
            department: '$_id',
            models: { $slice: ['$models', 5] }, // Top 5 models per department
            totalModels: 1
          }
        }
      ]),

      // Cost analysis by department
      UniversityUsage.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: '$department',
            totalCost: { $sum: '$cost.total' },
            averageCostPerRequest: { $avg: '$cost.total' },
            minCost: { $min: '$cost.total' },
            maxCost: { $max: '$cost.total' }
          }
        },
        { $sort: { totalCost: -1 } }
      ])
    ]);

    // Combine budget information with department stats
    const departmentWithBudget = departmentStats.map(dept => {
      const budgetInfo = budgetStats.find(b => b._id === dept.department);
      const userInfo = userStats.find(u => u.department === dept.department);
      const modelInfo = modelUsage.find(m => m.department === dept.department);
      const costInfo = costAnalysis.find(c => c._id === dept.department);

      return {
        ...dept,
        budget: budgetInfo || {
          totalBudget: 0,
          totalSpent: 0,
          remainingBudget: 0
        },
        topUsers: userInfo?.users || [],
        totalUsers: userInfo?.totalUsers || 0,
        topModels: modelInfo?.models || [],
        totalModels: modelInfo?.totalModels || 0,
        costAnalysis: costInfo || {
          totalCost: 0,
          averageCostPerRequest: 0,
          minCost: 0,
          maxCost: 0
        }
      };
    });

    res.json({
      success: true,
      data: {
        departments: departmentWithBudget,
        totalDepartments: departmentWithBudget.length,
        timeframe,
        summary: {
          totalRequests: departmentWithBudget.reduce((sum, dept) => sum + dept.requests, 0),
          totalCost: departmentWithBudget.reduce((sum, dept) => sum + dept.cost, 0),
          totalUsers: departmentWithBudget.reduce((sum, dept) => sum + dept.uniqueUsers, 0),
          averageRequestsPerDept: Math.round(departmentWithBudget.reduce((sum, dept) => sum + dept.requests, 0) / departmentWithBudget.length) || 0
        }
      }
    });

  } catch (error) {
    logger.error('[Analytics] Get department analytics error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get department analytics'
    });
  }
});

// ============================================
// REAL-TIME ANALYTICS
// ============================================

/**
 * GET /api/university/analytics/system - Get comprehensive system analytics
 */
router.get('/system', async (req, res) => {
  try {
    const { timeframe = '24h' } = req.query;

    // Calculate date range
    let startDate = new Date();
    switch (timeframe) {
      case '1h':
        startDate.setHours(startDate.getHours() - 1);
        break;
      case '24h':
        startDate.setDate(startDate.getDate() - 1);
        break;
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      default:
        startDate.setDate(startDate.getDate() - 1);
    }

    // Get comprehensive system analytics
    const [
      overviewStats,
      usageStats,
      costStats,
      performanceStats,
      realtimeStats,
      departmentStats,
      userStats
    ] = await Promise.all([
      // Overview statistics
      Promise.all([
        User.countDocuments(),
        User.countDocuments({ disabled: false }),
        UniversityUsage.countDocuments({ requestTime: { $gte: startDate } }),
        UniversityBudget.countDocuments()
      ]),

      // Usage statistics
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: 1 },
            totalTokens: { $sum: '$tokensUsed.total' },
            totalCost: { $sum: '$cost.total' },
            averageResponseTime: { $avg: '$responseTime' }
          }
        }
      ]),

      // Cost statistics
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: null,
            totalCost: { $sum: '$cost.total' },
            averageCostPerRequest: { $avg: '$cost.total' }
          }
        }
      ]),

      // Performance statistics
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: null,
            averageResponseTime: { $avg: '$responseTime' },
            minResponseTime: { $min: '$responseTime' },
            maxResponseTime: { $max: '$responseTime' }
          }
        }
      ]),

      // Real-time stats (last 5 minutes)
      (() => {
        const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
        return UniversityUsage.aggregate([
          { $match: { requestTime: { $gte: fiveMinutesAgo } } },
          {
            $group: {
              _id: null,
              requests: { $sum: 1 },
              users: { $addToSet: '$userId' }
            }
          }
        ]);
      })(),

      // Department statistics
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: '$department',
            requests: { $sum: 1 },
            cost: { $sum: '$cost.total' },
            users: { $addToSet: '$userId' }
          }
        },
        {
          $project: {
            department: '$_id',
            requests: 1,
            cost: 1,
            uniqueUsers: { $size: '$users' }
          }
        },
        { $sort: { requests: -1 } }
      ]),

      // User statistics
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        {
          $group: {
            _id: '$userId',
            requests: { $sum: 1 },
            cost: { $sum: '$cost.total' },
            tokens: { $sum: '$tokensUsed.total' }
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
        { $unwind: '$userInfo' },
        {
          $project: {
            userId: '$_id',
            name: '$userInfo.name',
            email: '$userInfo.email',
            department: '$userInfo.department',
            requests: 1,
            cost: 1,
            tokens: 1
          }
        },
        { $sort: { requests: -1 } },
        { $limit: 10 }
      ])
    ]);

    // Calculate system health score
    const avgResponseTime = performanceStats[0]?.averageResponseTime || 0;
    const totalRequests = usageStats[0]?.totalRequests || 0;
    const healthScore = Math.max(0, 100 - (avgResponseTime / 100) - (totalRequests > 1000 ? 10 : 0));

    // Get budget utilization
    const budgets = await UniversityBudget.find().lean();
    const totalBudget = budgets.reduce((sum, budget) => sum + budget.totalBudget, 0);
    const totalSpent = usageStats[0]?.totalCost || 0;
    const budgetUtilization = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

    res.json({
      success: true,
      data: {
        system: {
          health: {
            score: Math.round(healthScore),
            status: healthScore > 80 ? 'excellent' : healthScore > 60 ? 'good' : healthScore > 40 ? 'fair' : 'poor'
          },
          uptime: '99.9%', // Placeholder - would need actual uptime tracking
          version: '1.2.8',
          lastUpdated: new Date().toISOString()
        },
        overview: {
          totalUsers: overviewStats[0],
          activeUsers: overviewStats[1],
          totalDepartments: budgets.length,
          totalBudget,
          budgetUtilization: Math.round(budgetUtilization)
        },
        usage: {
          totalRequests: usageStats[0]?.totalRequests || 0,
          totalTokens: usageStats[0]?.totalTokens || 0,
          totalCost: usageStats[0]?.totalCost || 0,
          averageResponseTime: Math.round(usageStats[0]?.averageResponseTime || 0),
          activeUsersLast5Min: realtimeStats[0]?.users?.length || 0,
          requestsLast5Min: realtimeStats[0]?.requests || 0
        },
        performance: {
          averageResponseTime: Math.round(performanceStats[0]?.averageResponseTime || 0),
          minResponseTime: Math.round(performanceStats[0]?.minResponseTime || 0),
          maxResponseTime: Math.round(performanceStats[0]?.maxResponseTime || 0),
          averageCostPerRequest: Math.round(costStats[0]?.averageCostPerRequest || 0)
        },
        departments: departmentStats,
        topUsers: userStats,
        timeframe
      }
    });

  } catch (error) {
    logger.error('[Analytics] Get system analytics error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get system analytics'
    });
  }
});

/**
 * GET /api/university/analytics/realtime - Get real-time analytics
 */
router.get('/realtime', async (req, res) => {
  try {
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    // Get real-time metrics
    const [
      recentActivity,
      activeUsers,
      systemLoad,
      errorRate
    ] = await Promise.all([
      // Recent activity (last 5 minutes)
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: fiveMinutesAgo } } },
        {
          $group: {
            _id: null,
            requests: { $sum: 1 },
            tokens: { $sum: '$tokensUsed.total' },
            cost: { $sum: '$cost.total' },
            users: { $addToSet: '$userId' }
          }
        }
      ]),
      
      // Active users (last hour)
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: oneHourAgo } } },
        {
          $group: {
            _id: '$userId',
            lastActivity: { $max: '$requestTime' },
            requests: { $sum: 1 }
          }
        },
        { $match: { requests: { $gte: 1 } } },
        { $count: 'activeUsers' }
      ]),
      
      // System load (requests per minute)
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: fiveMinutesAgo } } },
        {
          $group: {
            _id: { $minute: '$requestTime' },
            requests: { $sum: 1 }
          }
        }
      ]),
      
      // Error rate (last 5 minutes)
      APIUsageLog.aggregate([
        { $match: { createdAt: { $gte: fiveMinutesAgo } } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            errors: { $sum: { $cond: ['$success', 0, 1] } }
          }
        }
      ])
    ]);

    const requestsPerMinute = recentActivity[0]?.requests / 5 || 0;
    const activeUsersCount = activeUsers[0]?.activeUsers || 0;
    const currentErrorRate = errorRate[0]?.total > 0 ? 
      (errorRate[0]?.errors / errorRate[0]?.total) * 100 : 0;

    res.json({
      success: true,
      data: {
        activity: {
          requestsLast5Min: recentActivity[0]?.requests || 0,
          tokensLast5Min: recentActivity[0]?.tokens || 0,
          costLast5Min: recentActivity[0]?.cost || 0,
          requestsPerMinute: Math.round(requestsPerMinute * 10) / 10
        },
        users: {
          activeNow: activeUsersCount,
          activeLast5Min: recentActivity[0]?.users?.length || 0
        },
        system: {
          load: requestsPerMinute,
          errorRate: Math.round(currentErrorRate * 100) / 100,
          status: currentErrorRate > 10 ? 'degraded' : 'healthy'
        },
        timestamp: now.toISOString()
      }
    });

  } catch (error) {
    logger.error('[Analytics] Get realtime error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get real-time analytics'
    });
  }
});

// ============================================
// EXPORT ANALYTICS
// ============================================

/**
 * GET /api/university/analytics/export - Export analytics data
 */
router.get('/export', async (req, res) => {
  try {
    const {
      timeframe = '24h',
      format = 'json',
      includeDepartments = true,
      includeUsers = true,
      includeUsage = true,
      includeCost = true,
      departmentId
    } = req.query;

    // Calculate date range
    let startDate = new Date();
    switch (timeframe) {
      case '1h':
        startDate.setHours(startDate.getHours() - 1);
        break;
      case '24h':
        startDate.setDate(startDate.getDate() - 1);
        break;
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      default:
        startDate.setDate(startDate.getDate() - 1);
    }

    // Build base query filter
    const matchQuery = { requestTime: { $gte: startDate } };
    if (departmentId) {
      matchQuery.department = departmentId;
    }

    // Gather all requested data
    const exportData = {
      metadata: {
        exportTime: new Date().toISOString(),
        timeframe,
        format,
        generatedBy: req.user?.name || req.user?.email || 'admin',
        exportId: new (require('mongoose').Types.ObjectId)().toString()
      },
      summary: {}
    };

    // Get basic summary
    const basicStats = await UniversityUsage.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          totalTokens: { $sum: '$tokensUsed.total' },
          totalCost: { $sum: '$cost.total' },
          uniqueUsers: { $addToSet: '$userId' },
          uniqueDepartments: { $addToSet: '$department' }
        }
      }
    ]);

    if (basicStats.length > 0) {
      exportData.summary = {
        totalRequests: basicStats[0].totalRequests,
        totalTokens: basicStats[0].totalTokens,
        totalCost: basicStats[0].totalCost,
        uniqueUsers: basicStats[0].uniqueUsers.length,
        uniqueDepartments: basicStats[0].uniqueDepartments.length,
        averageCostPerRequest: basicStats[0].totalCost / basicStats[0].totalRequests
      };
    }

    // Include department data if requested
    if (includeDepartments === 'true') {
      const departmentData = await UniversityUsage.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: '$department',
            requests: { $sum: 1 },
            tokens: { $sum: '$tokensUsed.total' },
            cost: { $sum: '$cost.total' },
            users: { $addToSet: '$userId' },
            averageResponseTime: { $avg: '$responseTime' }
          }
        },
        {
          $project: {
            department: '$_id',
            requests: 1,
            tokens: 1,
            cost: 1,
            uniqueUsers: { $size: '$users' },
            averageResponseTime: { $round: ['$averageResponseTime', 2] }
          }
        },
        { $sort: { requests: -1 } }
      ]);

      // Add budget information
      const budgets = await UniversityBudget.find(
        departmentId ? { department: departmentId } : {}
      ).lean();

      const departmentWithBudget = departmentData.map(dept => {
        const budget = budgets.find(b => b.department === dept.department);
        return {
          ...dept,
          budget: budget?.totalBudget || 0,
          budgetSpent: budget?.totalSpent || 0,
          budgetRemaining: budget?.remainingBudget || 0,
          budgetUtilization: budget?.totalBudget > 0 ?
            Math.round((budget.totalSpent / budget.totalBudget) * 100) : 0
        };
      });

      exportData.departments = departmentWithBudget;
    }

    // Include user data if requested
    if (includeUsers === 'true') {
      const userData = await UniversityUsage.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: {
              userId: '$userId',
              department: '$department'
            },
            requests: { $sum: 1 },
            tokens: { $sum: '$tokensUsed.total' },
            cost: { $sum: '$cost.total' },
            modelsUsed: { $addToSet: '$model' },
            lastActivity: { $max: '$requestTime' },
            averageResponseTime: { $avg: '$responseTime' }
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: '_id.userId',
            foreignField: '_id',
            as: 'userInfo'
          }
        },
        { $unwind: '$userInfo' },
        {
          $project: {
            userId: '$_id.userId',
            name: '$userInfo.name',
            email: '$userInfo.email',
            department: '$_id.department',
            userRole: '$userInfo.role',
            requests: 1,
            tokens: 1,
            cost: 1,
            uniqueModels: { $size: '$modelsUsed' },
            modelsUsed: 1,
            lastActivity: 1,
            averageResponseTime: { $round: ['$averageResponseTime', 2] }
          }
        },
        { $sort: { requests: -1 } }
      ]);

      exportData.users = userData;
    }

    // Include detailed usage data if requested
    if (includeUsage === 'true') {
      const usageTimeline = await UniversityUsage.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: {
              year: { $year: '$requestTime' },
              month: { $month: '$requestTime' },
              day: { $dayOfMonth: '$requestTime' },
              hour: { $hour: '$requestTime' }
            },
            requests: { $sum: 1 },
            tokens: { $sum: '$tokensUsed.total' },
            cost: { $sum: '$cost.total' },
            users: { $addToSet: '$userId' },
            averageResponseTime: { $avg: '$responseTime' }
          }
        },
        {
          $project: {
            timestamp: {
              $dateFromParts: {
                year: '$_id.year',
                month: '$_id.month',
                day: '$_id.day',
                hour: '$_id.hour'
              }
            },
            requests: 1,
            tokens: 1,
            cost: 1,
            uniqueUsers: { $size: '$users' },
            averageResponseTime: { $round: ['$averageResponseTime', 2] }
          }
        },
        { $sort: { timestamp: 1 } }
      ]);

      // Model usage breakdown
      const modelUsage = await UniversityUsage.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: '$model',
            requests: { $sum: 1 },
            tokens: { $sum: '$tokensUsed.total' },
            cost: { $sum: '$cost.total' },
            averageCostPerRequest: { $avg: '$cost.total' },
            modelTier: { $first: '$modelTier' }
          }
        },
        {
          $project: {
            model: '$_id',
            requests: 1,
            tokens: 1,
            cost: 1,
            averageCostPerRequest: { $round: ['$averageCostPerRequest', 6] },
            modelTier: 1
          }
        },
        { $sort: { requests: -1 } }
      ]);

      exportData.usage = {
        timeline: usageTimeline,
        models: modelUsage
      };
    }

    // Include cost analysis if requested
    if (includeCost === 'true') {
      const costAnalysis = await UniversityUsage.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: {
              department: '$department',
              modelTier: '$modelTier'
            },
            requests: { $sum: 1 },
            tokens: { $sum: '$tokensUsed.total' },
            cost: { $sum: '$cost.total' },
            averageCostPerRequest: { $avg: '$cost.total' }
          }
        },
        {
          $group: {
            _id: '$_id.department',
            costBreakdown: {
              $push: {
                modelTier: '$_id.modelTier',
                requests: '$requests',
                tokens: '$tokens',
                cost: '$cost',
                averageCostPerRequest: { $round: ['$averageCostPerRequest', 6] }
              }
            },
            totalDepartmentCost: { $sum: '$cost' }
          }
        },
        {
          $project: {
            department: '$_id',
            costBreakdown: 1,
            totalDepartmentCost: 1
          }
        },
        { $sort: { totalDepartmentCost: -1 } }
      ]);

      exportData.cost = {
        byDepartmentAndTier: costAnalysis
      };
    }

    // Log export activity
    if (req.user) {
      try {
        await AuditService.logAction({
          userId: req.user._id || req.user.id,
          userEmail: req.user.email,
          userRole: req.user.role,
          action: 'DATA_EXPORT',
          resourceType: 'SYSTEM',
          description: `Exported university analytics data: ${format} format, ${timeframe} timeframe`,
          ipAddress: req.ip || req.connection.remoteAddress || '127.0.0.1',
          metadata: {
            timeframe,
            format,
            includeDepartments,
            includeUsers,
            includeUsage,
            includeCost,
            departmentId,
            exportId: exportData.metadata.exportId
          },
          severity: 'LOW'
        });
      } catch (auditError) {
        logger.warn('[Analytics] Failed to log audit activity:', auditError.message);
      }
    }

    // Format response based on requested format
    if (format === 'csv') {
      // Convert to CSV format (simplified for departments)
      const csvHeader = 'Department,Requests,Tokens,Cost,Unique Users,Avg Response Time,Budget,Budget Spent,Budget Utilization\n';
      const csvRows = exportData.departments?.map(dept =>
        `${dept.department},${dept.requests},${dept.tokens},${dept.cost},${dept.uniqueUsers},${dept.averageResponseTime},${dept.budget},${dept.budgetSpent},${dept.budgetUtilization}`
      )?.join('\n') || '';

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="analytics-export-${Date.now()}.csv"`);
      return res.send(csvHeader + csvRows);
    }

    // Default JSON format
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="analytics-export-${Date.now()}.json"`);
    res.json(exportData);

  } catch (error) {
    logger.error('[Analytics] Export error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to export analytics data'
    });
  }
});

module.exports = router;