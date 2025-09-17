const express = require('express');
const { logger } = require('@librechat/data-schemas');
const APITrackingService = require('../../services/APITrackingService');
const APIUsageLog = require('../../models/APIUsageLog');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const { checkAdminOrHigher } = require('~/server/middleware/roles/university');

const router = express.Router();

// Apply authentication middleware
router.use(requireJwtAuth);
router.use(checkAdminOrHigher);
router.use(checkAdminOrHigher);

/**
 * Get comprehensive API analytics
 * GET/POST /api/university/api-monitoring/analytics
 */
router.get('/analytics', async (req, res) => {
  await handleAnalyticsRequest(req, res);
});

router.post('/analytics', async (req, res) => {
  await handleAnalyticsRequest(req, res);
});

// Analytics cache for 1-minute delay
const analyticsCache = {};

// Common analytics handler
async function handleAnalyticsRequest(req, res) {
  try {
    // Parse parameters from query (GET) or body (POST)
    let startDate, endDate, department, userRole, apiCategory, model, includeSystemMetrics, includeSecurityMetrics;
    
    if (req.method === 'POST') {
      const body = req.body;
      startDate = new Date(body.startDate);
      endDate = new Date(body.endDate);
      department = body.department;
      userRole = body.userRole;
      apiCategory = body.apiCategory;
      model = body.model;
      includeSystemMetrics = body.includeSystemMetrics !== false;
      includeSecurityMetrics = body.includeSecurityMetrics !== false;
    } else {
      startDate = new Date(req.query.startDate || Date.now() - 30 * 24 * 60 * 60 * 1000);
      endDate = new Date(req.query.endDate || Date.now());
      department = req.query.department;
      userRole = req.query.userRole;
      apiCategory = req.query.apiCategory;
      model = req.query.model;
    }

    const filters = {};
    if (department) filters.department = department;
    if (userRole) filters.userRole = userRole;
    if (apiCategory) filters.apiCategory = apiCategory;
    if (model) filters.model = model;

    // Implement 1-minute caching to prevent overwhelming
    const cacheKey = `analytics_${JSON.stringify(filters)}_${startDate.toISOString()}_${endDate.toISOString()}`;
    const now = Date.now();
    if (analyticsCache[cacheKey] && (now - analyticsCache[cacheKey].timestamp) < 60000) {
      return res.json(analyticsCache[cacheKey].data);
    }

    const analytics = await APITrackingService.getAnalytics(
      new Date(startDate),
      new Date(endDate),
      filters
    );

    const responseData = {
      success: true,
      data: analytics,
      period: {
        startDate,
        endDate
      },
      filters
    };

    // Cache the response for 1 minute
    analyticsCache[cacheKey] = {
      data: responseData,
      timestamp: now
    };

    // Clean up old cache entries
    Object.keys(analyticsCache).forEach(key => {
      if (now - analyticsCache[key].timestamp > 120000) { // Remove after 2 minutes
        delete analyticsCache[key];
      }
    });

    res.json(responseData);
  } catch (error) {
    logger.error('[API Monitoring] Error getting analytics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get API analytics'
    });
  }
}

/**
 * Get real-time usage statistics
 * GET /api/university/api-monitoring/real-time
 */
router.get('/real-time', async (req, res) => {
  try {
    const stats = await APITrackingService.getRealTimeStats();
    
    res.json({
      success: true,
      data: stats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[API Monitoring] Error getting real-time stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get real-time statistics'
    });
  }
});

/**
 * Get API usage by category with detailed breakdown
 * GET /api/university/api-monitoring/categories
 */
router.get('/categories', async (req, res) => {
  try {
    const {
      startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7 days ago
      endDate = new Date()
    } = req.query;

    const categoryStats = await APIUsageLog.aggregate([
      {
        $match: {
          createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) }
        }
      },
      {
        $group: {
          _id: {
            category: '$apiCategory',
            date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }
          },
          totalRequests: { $sum: 1 },
          successfulRequests: { $sum: { $cond: ['$success', 1, 0] } },
          totalCost: { $sum: '$estimatedCost' },
          avgResponseTime: { $avg: '$responseTime' },
          totalTokens: { $sum: '$tokensUsed.total' }
        }
      },
      {
        $group: {
          _id: '$_id.category',
          dailyStats: {
            $push: {
              date: '$_id.date',
              totalRequests: '$totalRequests',
              successfulRequests: '$successfulRequests',
              totalCost: '$totalCost',
              avgResponseTime: '$avgResponseTime',
              totalTokens: '$totalTokens'
            }
          },
          totalRequests: { $sum: '$totalRequests' },
          totalCost: { $sum: '$totalCost' },
          avgResponseTime: { $avg: '$avgResponseTime' }
        }
      },
      { $sort: { totalRequests: -1 } }
    ]);

    res.json({
      success: true,
      data: categoryStats,
      period: { startDate, endDate }
    });
  } catch (error) {
    logger.error('[API Monitoring] Error getting category stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get category statistics'
    });
  }
});

/**
 * Get top API consumers (users)
 * GET /api/university/api-monitoring/top-users
 */
router.get('/top-users', async (req, res) => {
  try {
    const {
      startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate = new Date(),
      limit = 20
    } = req.query;

    const topUsers = await APIUsageLog.aggregate([
      {
        $match: {
          createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) }
        }
      },
      {
        $group: {
          _id: '$userId',
          totalRequests: { $sum: 1 },
          totalCost: { $sum: '$estimatedCost' },
          totalTokens: { $sum: '$tokensUsed.total' },
          avgResponseTime: { $avg: '$responseTime' },
          errorCount: { $sum: { $cond: ['$success', 0, 1] } },
          department: { $first: '$department' },
          userRole: { $first: '$userRole' },
          categories: { $addToSet: '$apiCategory' }
        }
      },
      {
        $addFields: {
          errorRate: { $divide: ['$errorCount', '$totalRequests'] },
          costPerRequest: { $divide: ['$totalCost', '$totalRequests'] }
        }
      },
      { $sort: { totalCost: -1 } },
      { $limit: parseInt(limit) }
    ]);

    // Populate user information
    const User = require('../../models/User');
    const populatedUsers = await Promise.all(
      topUsers.map(async (userStat) => {
        try {
          const user = await User.findById(userStat._id).select('name email');
          return {
            ...userStat,
            user: user ? { name: user.name, email: user.email } : null
          };
        } catch (error) {
          return userStat;
        }
      })
    );

    res.json({
      success: true,
      data: populatedUsers,
      period: { startDate, endDate }
    });
  } catch (error) {
    logger.error('[API Monitoring] Error getting top users:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get top users'
    });
  }
});

/**
 * Get model usage statistics
 * GET /api/university/api-monitoring/models
 */
router.get('/models', async (req, res) => {
  try {
    const {
      startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate = new Date()
    } = req.query;

    const modelStats = await APIUsageLog.aggregate([
      {
        $match: {
          createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) },
          model: { $exists: true, $ne: null }
        }
      },
      {
        $group: {
          _id: {
            model: '$model',
            date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }
          },
          totalRequests: { $sum: 1 },
          totalCost: { $sum: '$estimatedCost' },
          totalTokens: { $sum: '$tokensUsed.total' },
          avgResponseTime: { $avg: '$responseTime' },
          modelTier: { $first: '$modelTier' }
        }
      },
      {
        $group: {
          _id: '$_id.model',
          dailyStats: {
            $push: {
              date: '$_id.date',
              totalRequests: '$totalRequests',
              totalCost: '$totalCost',
              totalTokens: '$totalTokens',
              avgResponseTime: '$avgResponseTime'
            }
          },
          totalRequests: { $sum: '$totalRequests' },
          totalCost: { $sum: '$totalCost' },
          totalTokens: { $sum: '$totalTokens' },
          avgResponseTime: { $avg: '$avgResponseTime' },
          modelTier: { $first: '$modelTier' }
        }
      },
      { $sort: { totalCost: -1 } }
    ]);

    res.json({
      success: true,
      data: modelStats,
      period: { startDate, endDate }
    });
  } catch (error) {
    logger.error('[API Monitoring] Error getting model stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get model statistics'
    });
  }
});

/**
 * Get department usage breakdown
 * GET /api/university/api-monitoring/departments
 */
router.get('/departments', async (req, res) => {
  try {
    const {
      startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate = new Date()
    } = req.query;

    const departmentStats = await APIUsageLog.aggregate([
      {
        $match: {
          createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) },
          department: { $exists: true, $ne: null }
        }
      },
      {
        $group: {
          _id: '$department',
          totalRequests: { $sum: 1 },
          totalCost: { $sum: '$estimatedCost' },
          totalTokens: { $sum: '$tokensUsed.total' },
          uniqueUsers: { $addToSet: '$userId' },
          avgResponseTime: { $avg: '$responseTime' },
          errorCount: { $sum: { $cond: ['$success', 0, 1] } },
          categories: { $addToSet: '$apiCategory' }
        }
      },
      {
        $addFields: {
          uniqueUserCount: { $size: '$uniqueUsers' },
          errorRate: { $divide: ['$errorCount', '$totalRequests'] },
          costPerUser: { $divide: ['$totalCost', { $size: '$uniqueUsers' }] }
        }
      },
      {
        $project: {
          totalRequests: 1,
          totalCost: 1,
          totalTokens: 1,
          uniqueUserCount: 1,
          avgResponseTime: 1,
          errorRate: 1,
          costPerUser: 1,
          categories: 1
        }
      },
      { $sort: { totalCost: -1 } }
    ]);

    res.json({
      success: true,
      data: departmentStats,
      period: { startDate, endDate }
    });
  } catch (error) {
    logger.error('[API Monitoring] Error getting department stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get department statistics'
    });
  }
});

/**
 * Get error analysis
 * GET /api/university/api-monitoring/errors
 */
router.get('/errors', async (req, res) => {
  try {
    const {
      startDate = new Date(Date.now() - 24 * 60 * 60 * 1000), // 24 hours ago
      endDate = new Date(),
      limit = 50
    } = req.query;

    const errorStats = await APIUsageLog.aggregate([
      {
        $match: {
          createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) },
          success: false
        }
      },
      {
        $group: {
          _id: {
            endpoint: '$endpoint',
            statusCode: '$statusCode',
            errorMessage: '$errorMessage'
          },
          count: { $sum: 1 },
          avgResponseTime: { $avg: '$responseTime' },
          lastOccurrence: { $max: '$createdAt' },
          affectedUsers: { $addToSet: '$userId' }
        }
      },
      {
        $addFields: {
          affectedUserCount: { $size: '$affectedUsers' }
        }
      },
      {
        $project: {
          endpoint: '$_id.endpoint',
          statusCode: '$_id.statusCode',
          errorMessage: '$_id.errorMessage',
          count: 1,
          avgResponseTime: 1,
          lastOccurrence: 1,
          affectedUserCount: 1
        }
      },
      { $sort: { count: -1 } },
      { $limit: parseInt(limit) }
    ]);

    res.json({
      success: true,
      data: errorStats,
      period: { startDate, endDate }
    });
  } catch (error) {
    logger.error('[API Monitoring] Error getting error stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get error statistics'
    });
  }
});

/**
 * Get performance metrics
 * GET /api/university/api-monitoring/performance
 */
router.get('/performance', async (req, res) => {
  try {
    const {
      startDate = new Date(Date.now() - 24 * 60 * 60 * 1000),
      endDate = new Date()
    } = req.query;

    const performanceStats = await APIUsageLog.aggregate([
      {
        $match: {
          createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) }
        }
      },
      {
        $group: {
          _id: {
            endpoint: '$endpoint',
            hour: { $hour: '$createdAt' }
          },
          avgResponseTime: { $avg: '$responseTime' },
          maxResponseTime: { $max: '$responseTime' },
          minResponseTime: { $min: '$responseTime' },
          requestCount: { $sum: 1 },
          errorCount: { $sum: { $cond: ['$success', 0, 1] } }
        }
      },
      {
        $group: {
          _id: '$_id.endpoint',
          hourlyStats: {
            $push: {
              hour: '$_id.hour',
              avgResponseTime: '$avgResponseTime',
              maxResponseTime: '$maxResponseTime',
              minResponseTime: '$minResponseTime',
              requestCount: '$requestCount',
              errorCount: '$errorCount'
            }
          },
          overallAvgResponseTime: { $avg: '$avgResponseTime' },
          totalRequests: { $sum: '$requestCount' },
          totalErrors: { $sum: '$errorCount' }
        }
      },
      {
        $addFields: {
          errorRate: { $divide: ['$totalErrors', '$totalRequests'] }
        }
      },
      { $sort: { overallAvgResponseTime: -1 } }
    ]);

    res.json({
      success: true,
      data: performanceStats,
      period: { startDate, endDate }
    });
  } catch (error) {
    logger.error('[API Monitoring] Error getting performance stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get performance statistics'
    });
  }
});

module.exports = router;