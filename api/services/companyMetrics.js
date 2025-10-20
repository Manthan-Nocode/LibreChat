/**
 * Company Metrics Service
 * High-level business logic for analytics and metrics
 *
 * Purpose: Provide reusable business logic that combines multiple aggregations
 * Uses: analyticsAggregations.js for low-level database queries
 */

const {
  getRealTimeMetrics,
  getModelUsageBreakdown,
  getBusinessUnitBreakdown,
  getCostSummary,
  getTimeSeriesData,
  getMonthlyTrend,
  getModelPerformance
} = require('./analyticsAggregations');

/**
 * Calculate date range based on timeframe/period
 * @param {String} period - Time period ('1h', '24h', '7d', '30d', '90d', 'all')
 * @returns {Date} Start date for filtering
 */
function calculateStartDate(period) {
  const now = new Date();
  const startDate = new Date(now);

  switch (period) {
    case '1h':
      startDate.setHours(now.getHours() - 1);
      break;
    case '24h':
    case '1d':
      startDate.setHours(now.getHours() - 24);
      break;
    case '7d':
      startDate.setDate(now.getDate() - 7);
      break;
    case '30d':
      startDate.setDate(now.getDate() - 30);
      break;
    case '90d':
      startDate.setDate(now.getDate() - 90);
      break;
    case 'all':
      startDate.setFullYear(2020); // Reasonable "all time" start
      break;
    default:
      startDate.setHours(now.getHours() - 24); // Default to 24h
  }

  return startDate;
}

/**
 * Normalize period format from various frontend inputs
 * @param {String} period - Raw period input
 * @returns {String} Normalized period
 */
function normalizePeriod(period) {
  const periodMap = {
    'last 1 hour': '1h',
    'last 24 hours': '24h',
    'last 7 days': '7d',
    'last 30 days': '30d',
    '1d': '24h',
    '1h': '1h',
    '24h': '24h',
    '7d': '7d',
    '30d': '30d',
    '90d': '90d',
    'all': '30d'
  };

  return periodMap[period?.toLowerCase()] || period || '24h';
}

/**
 * Get dashboard overview data
 * Combines real-time metrics, model usage, and business unit breakdowns
 *
 * @param {String} timeframe - Time period for filtering
 * @param {Number} totalUsers - Total user count (from User model)
 * @param {Number} activeUsers - Active user count (from User model)
 * @returns {Promise<Object>} Complete dashboard data
 */
async function getDashboardOverview(timeframe, totalUsers, activeUsers) {
  const startDate = calculateStartDate(timeframe);

  const [metrics, modelUsage, businessUnitUsage] = await Promise.all([
    getRealTimeMetrics(startDate),
    getModelUsageBreakdown(startDate),
    getBusinessUnitBreakdown(startDate)
  ]);

  return {
    timeframe,
    overview: {
      totalUsers,
      activeUsers,
      totalRequests: metrics.totalRequests,
      totalCost: metrics.totalCost,
      totalTokens: metrics.totalTokens,
      averageLatency: metrics.averageLatency || 0,
      errorRate: metrics.totalRequests > 0 ? (metrics.errorCount / metrics.totalRequests) : 0,
      premiumUsagePercentage: 0 // Calculated separately if needed
    },
    modelUsage,
    businessUnitUsage
  };
}

/**
 * Get comprehensive analytics data
 * Used by analytics main endpoint
 *
 * @param {String} period - Time period
 * @param {Number} totalUsers - Total user count
 * @param {Number} activeUsers - Active user count
 * @returns {Promise<Object>} Complete analytics data
 */
async function getComprehensiveAnalytics(period, totalUsers, activeUsers) {
  const normalizedPeriod = normalizePeriod(period);
  const startDate = calculateStartDate(normalizedPeriod);

  const [
    realTimeMetrics,
    modelUsage,
    timeSeriesData,
    businessUnitBreakdown,
    costSummary
  ] = await Promise.all([
    getRealTimeMetrics(startDate),
    getModelUsageBreakdown(startDate),
    getTimeSeriesData(startDate, '%Y-%m-%d'),
    getBusinessUnitBreakdown(startDate),
    getCostSummary(startDate)
  ]);

  const metrics = realTimeMetrics;

  return {
    usageMetrics: {
      totalRequests: metrics.totalRequests,
      totalUsers,
      averageSessionTime: 0, // Can be calculated if session data available
      peakHours: [] // Can be calculated from time series
    },
    costAnalysis: {
      totalSpend: costSummary.totalCost,
      averageCostPerRequest: costSummary.averageCostPerRequest,
      monthlyTrend: 0, // Placeholder
      topSpendingBusinessUnits: businessUnitBreakdown.slice(0, 5),
      topSpendingDepartments: businessUnitBreakdown.slice(0, 5) // Same as business units for now
    },
    performanceMetrics: {
      averageLatency: metrics.averageLatency || 0,
      successRate: metrics.totalRequests > 0 ?
        ((metrics.totalRequests - metrics.errorCount) / metrics.totalRequests * 100) : 100,
      errorRate: metrics.totalRequests > 0 ?
        (metrics.errorCount / metrics.totalRequests * 100) : 0,
      uptime: 99.9 // Placeholder - would come from monitoring service
    },
    timeSeriesData,
    businessUnitBreakdown,
    departmentBreakdown: businessUnitBreakdown // Alias
  };
}

/**
 * Get real-time analytics for realtime endpoint
 * Last 24 hours and last hour metrics
 *
 * @returns {Promise<Object>} Realtime metrics
 */
async function getRealtimeAnalytics() {
  const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const lastHour = new Date(Date.now() - 60 * 60 * 1000);

  const [dailyMetrics, hourlyMetrics, topModels, topDepartments] = await Promise.all([
    getRealTimeMetrics(last24Hours),
    getRealTimeMetrics(lastHour),
    getModelUsageBreakdown(last24Hours).then(models => models.slice(0, 5)),
    getBusinessUnitBreakdown(last24Hours).then(depts => depts.slice(0, 5))
  ]);

  return {
    daily: {
      ...dailyMetrics,
      successRate: dailyMetrics.totalRequests > 0 ?
        ((dailyMetrics.totalRequests - dailyMetrics.errorCount) / dailyMetrics.totalRequests) : 1
    },
    hourly: {
      requests: hourlyMetrics.totalRequests
    },
    topModels: topModels.map(m => ({
      _id: m._id,
      requests: m.usage,
      cost: m.totalCost
    })),
    topDepartments: topDepartments.map(d => ({
      _id: d._id,
      requests: d.totalRequests,
      cost: d.totalCost
    })),
    timestamp: new Date().toISOString()
  };
}

/**
 * Get subscription overview metrics
 * Used by admin subscription endpoint
 *
 * @param {String} timeframe - Time period
 * @returns {Promise<Object>} Subscription metrics
 */
async function getSubscriptionMetrics(timeframe) {
  const startDate = calculateStartDate(timeframe);

  const [
    currentMetrics,
    monthlyTrend,
    costSummary,
    businessUnitBreakdown
  ] = await Promise.all([
    getRealTimeMetrics(startDate),
    getMonthlyTrend(new Date(Date.now() - 6 * 30 * 24 * 60 * 60 * 1000)), // Last 6 months
    getCostSummary(startDate),
    getBusinessUnitBreakdown(startDate)
  ]);

  return {
    currentPeriod: {
      totalCost: currentMetrics.totalCost,
      totalRequests: currentMetrics.totalRequests,
      averageLatency: currentMetrics.averageLatency
    },
    monthlyTrend,
    costBreakdown: {
      premium: costSummary.premiumCost,
      costOptimized: costSummary.costOptimizedCost,
      total: costSummary.totalCost
    },
    topSpenders: businessUnitBreakdown.slice(0, 10)
  };
}

/**
 * Get performance report data
 * Used by reports endpoint
 *
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 * @returns {Promise<Object>} Performance report data
 */
async function getPerformanceReport(startDate, endDate) {
  const additionalFilters = endDate ? { requestTime: { $lte: endDate } } : {};

  const [
    modelPerformance,
    timeSeriesData,
    costSummary
  ] = await Promise.all([
    getModelPerformance(startDate, additionalFilters),
    getTimeSeriesData(startDate, '%Y-%m-%d', additionalFilters),
    getCostSummary(startDate, additionalFilters)
  ]);

  return {
    modelPerformance,
    dailyTrends: timeSeriesData,
    summary: {
      totalCost: costSummary.totalCost,
      totalRequests: costSummary.totalRequests,
      averageCostPerRequest: costSummary.averageCostPerRequest
    }
  };
}

/**
 * Calculate success rate from metrics
 * @param {Number} totalRequests - Total request count
 * @param {Number} errorCount - Error count
 * @returns {Number} Success rate percentage
 */
function calculateSuccessRate(totalRequests, errorCount) {
  if (totalRequests === 0) return 100;
  return ((totalRequests - errorCount) / totalRequests) * 100;
}

/**
 * Calculate error rate from metrics
 * @param {Number} totalRequests - Total request count
 * @param {Number} errorCount - Error count
 * @returns {Number} Error rate percentage
 */
function calculateErrorRate(totalRequests, errorCount) {
  if (totalRequests === 0) return 0;
  return (errorCount / totalRequests) * 100;
}

/**
 * Format currency value
 * @param {Number} value - Numeric value
 * @param {Number} decimals - Decimal places (default: 2)
 * @returns {String} Formatted currency string
 */
function formatCurrency(value, decimals = 2) {
  return `$${(value || 0).toFixed(decimals)}`;
}

/**
 * Format large numbers with K/M suffixes
 * @param {Number} value - Numeric value
 * @returns {String} Formatted number string
 */
function formatNumber(value) {
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}M`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}K`;
  }
  return value.toString();
}

module.exports = {
  // Date utilities
  calculateStartDate,
  normalizePeriod,

  // High-level metrics
  getDashboardOverview,
  getComprehensiveAnalytics,
  getRealtimeAnalytics,
  getSubscriptionMetrics,
  getPerformanceReport,

  // Calculation utilities
  calculateSuccessRate,
  calculateErrorRate,

  // Formatting utilities
  formatCurrency,
  formatNumber
};
