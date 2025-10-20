/**
 * Analytics Aggregation Service
 * Centralized utility for CompanyUsage aggregation queries
 *
 * Purpose: Eliminate code duplication across 52 aggregate() calls
 * Coverage: admin.js (17), analytics.js (16), budget.js (3), reports.js (15), departments.js (1)
 */

const { CompanyUsage } = require('../models/company');

/**
 * Get real-time metrics (requests, cost, tokens, latency, errors)
 * Used in: admin.js (dashboard), analytics.js (main), reports.js
 *
 * @param {Date} startDate - Start date for filtering
 * @param {Object} additionalFilters - Additional match filters (optional)
 * @returns {Promise<Object>} Aggregated metrics
 */
async function getRealTimeMetrics(startDate, additionalFilters = {}) {
  const matchCriteria = {
    requestTime: { $gte: startDate },
    'tokensUsed.total': { $exists: true, $gt: 0 }, // Only AI requests
    ...additionalFilters
  };

  const result = await CompanyUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: null,
        totalRequests: { $sum: 1 },
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: { $ifNull: ['$tokensUsed.total', 0] } },
        averageLatency: {
          $avg: {
            $cond: {
              if: { $lt: ['$latency', 10000] },
              then: '$latency',
              else: 0
            }
          }
        },
        errorCount: {
          $sum: {
            $cond: { if: { $eq: ['$success', false] }, then: 1, else: 0 }
          }
        }
      }
    }
  ]);

  return result[0] || {
    totalRequests: 0,
    totalCost: 0,
    totalTokens: 0,
    averageLatency: 0,
    errorCount: 0
  };
}

/**
 * Get model usage breakdown
 * Used in: admin.js (dashboard), analytics.js, reports.js
 *
 * @param {Date} startDate - Start date for filtering
 * @param {Object} additionalFilters - Additional match filters (optional)
 * @returns {Promise<Array>} Model usage statistics
 */
async function getModelUsageBreakdown(startDate, additionalFilters = {}) {
  const matchCriteria = {
    requestTime: { $gte: startDate },
    ...additionalFilters
  };

  return await CompanyUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: '$model',
        usage: { $sum: 1 },
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: { $ifNull: ['$tokensUsed.total', 0] } }
      }
    },
    { $sort: { usage: -1 } }
  ]);
}

/**
 * Get business unit breakdown
 * Used in: admin.js (subscription), analytics.js, reports.js
 *
 * @param {Date} startDate - Start date for filtering
 * @param {Object} additionalFilters - Additional match filters (optional)
 * @returns {Promise<Array>} Business unit statistics
 */
async function getBusinessUnitBreakdown(startDate, additionalFilters = {}) {
  const matchCriteria = {
    requestTime: { $gte: startDate },
    ...additionalFilters
  };

  return await CompanyUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: '$businessUnit',
        userCount: { $addToSet: '$userId' },
        totalCost: { $sum: '$cost.total' },
        totalRequests: { $sum: 1 },
        avgLatency: { $avg: '$latency' }
      }
    },
    {
      $project: {
        _id: 1,
        userCount: { $size: '$userCount' },
        totalCost: 1,
        totalRequests: 1,
        avgLatency: 1
      }
    },
    { $sort: { totalCost: -1 } }
  ]);
}

/**
 * Get cost analysis breakdown
 * Used in: admin.js (analytics/costs), analytics.js, reports.js
 *
 * @param {Date} startDate - Start date for filtering
 * @param {String} groupByField - Field to group by ('model', 'businessUnit', 'modelTier')
 * @param {Object} additionalFilters - Additional match filters (optional)
 * @returns {Promise<Array>} Cost breakdown by specified field
 */
async function getCostBreakdown(startDate, groupByField = 'businessUnit', additionalFilters = {}) {
  const matchCriteria = {
    requestTime: { $gte: startDate },
    ...additionalFilters
  };

  return await CompanyUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: `$${groupByField}`,
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        requestCount: { $sum: 1 },
        avgCostPerRequest: { $avg: '$cost.total' }
      }
    },
    {
      $project: {
        name: '$_id',
        totalCost: { $round: ['$totalCost', 4] },
        totalTokens: 1,
        requestCount: 1,
        avgCostPerRequest: { $round: ['$avgCostPerRequest', 6] },
        costPerToken: {
          $round: [
            {
              $cond: [
                { $gt: ['$totalTokens', 0] },
                { $divide: ['$totalCost', '$totalTokens'] },
                0
              ]
            },
            8
          ]
        }
      }
    },
    { $sort: { totalCost: -1 } }
  ]);
}

/**
 * Get cost summary (total costs by tier)
 * Used in: admin.js (analytics/costs), analytics.js
 *
 * @param {Date} startDate - Start date for filtering
 * @param {Object} additionalFilters - Additional match filters (optional)
 * @returns {Promise<Object>} Total costs breakdown
 */
async function getCostSummary(startDate, additionalFilters = {}) {
  const matchCriteria = {
    requestTime: { $gte: startDate },
    ...additionalFilters
  };

  const result = await CompanyUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: null,
        totalCost: { $sum: '$cost.total' },
        premiumCost: {
          $sum: {
            $cond: [{ $eq: ['$modelTier', 'premium'] }, '$cost.total', 0]
          }
        },
        costOptimizedCost: {
          $sum: {
            $cond: [{ $eq: ['$modelTier', 'cost-optimized'] }, '$cost.total', 0]
          }
        },
        totalRequests: { $sum: 1 },
        totalTokens: { $sum: '$tokensUsed.total' },
        avgLatency: { $avg: '$latency' },
        averageCostPerRequest: { $avg: '$cost.total' },
        successCount: {
          $sum: { $cond: [{ $eq: ['$success', true] }, 1, 0] }
        }
      }
    }
  ]);

  return result[0] || {
    totalCost: 0,
    premiumCost: 0,
    costOptimizedCost: 0,
    totalRequests: 0,
    totalTokens: 0,
    avgLatency: 0,
    averageCostPerRequest: 0,
    successCount: 0
  };
}

/**
 * Get time series data (daily/hourly/monthly trends)
 * Used in: analytics.js, admin.js (subscription), reports.js
 *
 * @param {Date} startDate - Start date for filtering
 * @param {String} dateFormat - Date format string ('%Y-%m-%d', '%Y-%m-%d %H:00', '%Y-%m')
 * @param {Object} additionalFilters - Additional match filters (optional)
 * @returns {Promise<Array>} Time series data
 */
async function getTimeSeriesData(startDate, dateFormat = '%Y-%m-%d', additionalFilters = {}) {
  const matchCriteria = {
    requestTime: { $gte: startDate },
    ...additionalFilters
  };

  return await CompanyUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: { $dateToString: { format: dateFormat, date: '$requestTime' } },
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        requestCount: { $sum: 1 },
        avgLatency: { $avg: '$latency' },
        successCount: {
          $sum: { $cond: [{ $eq: ['$success', true] }, 1, 0] }
        },
        errorCount: {
          $sum: { $cond: [{ $ne: ['$success', true] }, 1, 0] }
        }
      }
    },
    { $sort: { '_id': 1 } },
    {
      $project: {
        date: '$_id',
        totalCost: 1,
        totalTokens: 1,
        requestCount: 1,
        avgLatency: 1,
        successCount: 1,
        errorCount: 1,
        successRate: {
          $cond: [
            { $gt: ['$requestCount', 0] },
            { $multiply: [{ $divide: ['$successCount', '$requestCount'] }, 100] },
            100
          ]
        },
        _id: 0
      }
    }
  ]);
}

/**
 * Get monthly trend data with month names
 * Used in: admin.js (subscription)
 *
 * @param {Date} startDate - Start date for filtering
 * @param {Object} additionalFilters - Additional match filters (optional)
 * @returns {Promise<Array>} Monthly trend with formatted month names
 */
async function getMonthlyTrend(startDate, additionalFilters = {}) {
  const matchCriteria = {
    requestTime: { $gte: startDate },
    ...additionalFilters
  };

  return await CompanyUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: {
          year: { $year: '$requestTime' },
          month: { $month: '$requestTime' }
        },
        cost: { $sum: '$cost.total' },
        requests: { $sum: 1 }
      }
    },
    { $sort: { '_id.year': 1, '_id.month': 1 } },
    {
      $project: {
        _id: 0,
        month: {
          $concat: [
            {
              $arrayElemAt: [
                ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
                '$_id.month'
              ]
            },
            ' ',
            { $toString: '$_id.year' }
          ]
        },
        cost: 1,
        requests: 1
      }
    }
  ]);
}

/**
 * Get user analytics (usage by userId)
 * Used in: admin.js (users list), reports.js
 *
 * @param {Array} userIds - Array of user IDs to filter
 * @param {Date} startDate - Start date for filtering
 * @param {Object} additionalFilters - Additional match filters (optional)
 * @returns {Promise<Array>} User usage statistics
 */
async function getUserAnalytics(userIds, startDate, additionalFilters = {}) {
  const matchCriteria = {
    userId: { $in: userIds },
    requestTime: { $gte: startDate },
    ...additionalFilters
  };

  return await CompanyUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: '$userId',
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        totalRequests: { $sum: 1 },
        lastActivity: { $max: '$requestTime' }
      }
    }
  ]);
}

/**
 * Get usage analytics with grouping (flexible aggregation)
 * Used in: admin.js (analytics/usage), analytics.js
 *
 * @param {Date} startDate - Start date for filtering
 * @param {Date} endDate - End date for filtering
 * @param {String} groupBy - Grouping granularity ('hour', 'day', 'month')
 * @param {Object} additionalFilters - Additional match filters (businessUnit, model, userRole)
 * @returns {Promise<Array>} Usage analytics grouped by time and filters
 */
async function getUsageAnalytics(startDate, endDate, groupBy = 'day', additionalFilters = {}) {
  const matchCriteria = {
    requestTime: { $gte: startDate, $lte: endDate },
    ...additionalFilters
  };

  // Determine date format based on groupBy
  const dateFormats = {
    hour: '%Y-%m-%d %H:00',
    day: '%Y-%m-%d',
    week: '%Y-%U',
    month: '%Y-%m'
  };
  const dateFormat = dateFormats[groupBy] || dateFormats.day;

  return await CompanyUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: dateFormat, date: '$requestTime' } },
          model: '$model',
          businessUnit: '$businessUnit',
          userRole: '$userRole'
        },
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        requestCount: { $sum: 1 },
        avgLatency: { $avg: '$latency' },
        errorCount: {
          $sum: { $cond: [{ $eq: ['$success', false] }, 1, 0] }
        }
      }
    },
    { $sort: { '_id.date': 1 } }
  ]);
}

/**
 * Get model performance metrics
 * Used in: reports.js
 *
 * @param {Date} startDate - Start date for filtering
 * @param {Object} additionalFilters - Additional match filters (optional)
 * @returns {Promise<Array>} Model performance statistics
 */
async function getModelPerformance(startDate, additionalFilters = {}) {
  const matchCriteria = {
    requestTime: { $gte: startDate },
    ...additionalFilters
  };

  return await CompanyUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: '$model',
        totalRequests: { $sum: 1 },
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        avgLatency: { $avg: '$latency' },
        successCount: {
          $sum: { $cond: [{ $eq: ['$success', true] }, 1, 0] }
        },
        errorCount: {
          $sum: { $cond: [{ $ne: ['$success', true] }, 1, 0] }
        }
      }
    },
    {
      $project: {
        model: '$_id',
        totalRequests: 1,
        totalCost: 1,
        totalTokens: 1,
        avgLatency: 1,
        successRate: {
          $cond: [
            { $gt: ['$totalRequests', 0] },
            { $multiply: [{ $divide: ['$successCount', '$totalRequests'] }, 100] },
            100
          ]
        },
        errorRate: {
          $cond: [
            { $gt: ['$totalRequests', 0] },
            { $multiply: [{ $divide: ['$errorCount', '$totalRequests'] }, 100] },
            0
          ]
        },
        _id: 0
      }
    },
    { $sort: { totalRequests: -1 } }
  ]);
}

/**
 * Get user activity by date range
 * Used in: admin.js (analytics/user-usage), reports.js
 *
 * @param {String} userId - User ID to filter
 * @param {Date} startDate - Start date for filtering
 * @param {String} dateFormat - Date format for grouping
 * @returns {Promise<Array>} User activity grouped by date
 */
async function getUserActivityByDate(userId, startDate, dateFormat = '%Y-%m-%d') {
  return await CompanyUsage.aggregate([
    {
      $match: {
        userId: userId,
        requestTime: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: dateFormat, date: '$requestTime' } }
        },
        requests: { $sum: 1 },
        cost: { $sum: '$cost.total' },
        tokens: { $sum: '$tokensUsed.total' }
      }
    },
    { $sort: { '_id.date': 1 } },
    {
      $project: {
        date: '$_id.date',
        requests: 1,
        cost: 1,
        tokens: 1,
        _id: 0
      }
    }
  ]);
}

/**
 * Get model usage by user
 * Used in: admin.js (analytics/user-models)
 *
 * @param {String} userId - User ID to filter
 * @param {Date} startDate - Start date for filtering
 * @returns {Promise<Array>} Model usage statistics for user
 */
async function getUserModelUsage(userId, startDate) {
  const models = await CompanyUsage.aggregate([
    {
      $match: {
        userId: userId,
        requestTime: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: '$model',
        requests: { $sum: 1 },
        cost: { $sum: '$cost.total' },
        tokens: { $sum: '$tokensUsed.total' }
      }
    },
    { $sort: { requests: -1 } }
  ]);

  // Calculate percentages
  const totalRequests = models.reduce((sum, model) => sum + model.requests, 0);
  return models.map(model => ({
    model: model._id,
    requests: model.requests,
    cost: model.cost,
    tokens: model.tokens,
    percentage: totalRequests > 0 ? (model.requests / totalRequests) * 100 : 0
  }));
}

/**
 * Get report data aggregation
 * Used in: admin.js (reports generation)
 *
 * @param {Date} startDate - Start date for filtering
 * @param {Object} additionalFilters - Additional match filters (optional)
 * @returns {Promise<Array>} Report data grouped by date, businessUnit, and model
 */
async function getReportData(startDate, additionalFilters = {}) {
  const matchCriteria = {
    requestTime: { $gte: startDate },
    ...additionalFilters
  };

  return await CompanyUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: '%Y-%m-%d', date: '$requestTime' } },
          businessUnit: '$businessUnit',
          model: '$model'
        },
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        requestCount: { $sum: 1 }
      }
    },
    { $sort: { '_id.date': -1 } },
    { $limit: 100 }
  ]);
}

/**
 * Get current period summary (for budget tracking)
 * Used in: budget.js
 *
 * @param {Date} startDate - Start date of current period
 * @param {Date} endDate - End date of current period
 * @param {Object} additionalFilters - Additional match filters (businessUnit, etc.)
 * @returns {Promise<Object>} Current period spending summary
 */
async function getCurrentPeriodSummary(startDate, endDate, additionalFilters = {}) {
  const matchCriteria = {
    requestTime: { $gte: startDate, $lte: endDate },
    ...additionalFilters
  };

  const result = await CompanyUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: null,
        totalCost: { $sum: '$cost.total' },
        totalRequests: { $sum: 1 },
        totalTokens: { $sum: '$tokensUsed.total' }
      }
    }
  ]);

  return result[0] || {
    totalCost: 0,
    totalRequests: 0,
    totalTokens: 0
  };
}

module.exports = {
  getRealTimeMetrics,
  getModelUsageBreakdown,
  getBusinessUnitBreakdown,
  getCostBreakdown,
  getCostSummary,
  getTimeSeriesData,
  getMonthlyTrend,
  getUserAnalytics,
  getUsageAnalytics,
  getModelPerformance,
  getUserActivityByDate,
  getUserModelUsage,
  getReportData,
  getCurrentPeriodSummary
};
