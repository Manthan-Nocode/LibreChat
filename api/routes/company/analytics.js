const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const { CompanyUsage, CompanyBudget, Department } = require('../../models/company');
const { User } = require('../../models');
const asyncHandler = require('../../middleware/asyncHandler');
const { ValidationError, DatabaseError } = require('../../utils/errors');
const logger = require('~/config/winston');
// MIGRATION COMPLETE: Now using CompanyUsage instead of UniversityUsage

// Import refactored analytics services
const { getDashboardOverview } = require('../../services/companyMetrics');
const {
  getRealTimeMetrics,
  getModelUsageBreakdown,
  getBusinessUnitBreakdown,
  getTimeSeriesData,
  getCostSummary,
  getCostBreakdown,
  getUsageAnalytics
} = require('../../services/analyticsAggregations');

const router = express.Router();

router.use(requireJwtAuth);
router.use(checkAdminOrHigher);

// GET /api/Enterprise/admin/analytics - Main analytics endpoint (root)
router.get('/', asyncHandler(async (req, res) => {
  let { period = '24h' } = req.query;
  
  // Normalize period format (frontend sends various formats)
  const periodMap = {
    // Frontend dropdown formats
    'last 1 hour': '1h',
    'last 24 hours': '24h',
    'last 7 days': '7d',
    'last 30 days': '30d',
    // Short formats
    '1d': '24h',
    '1h': '1h',
    '24h': '24h',
    '7d': '7d',
    '30d': '30d',
    '90d': '90d',
    'all': '30d'
  };
  
  period = periodMap[period.toLowerCase()] || period;
  
  // Validate period parameter
  const validPeriods = ['1h', '24h', '7d', '30d', '90d'];
  if (!validPeriods.includes(period)) {
    throw new ValidationError(`Invalid period. Must be one of: 1h, 24h (or 1d), 7d, 30d, 90d, all`, {
      received: req.query.period,
      normalized: period,
      validOptions: validPeriods
    });
  }
  
  // Calculate date range based on period
  const now = new Date();
  let startDate = new Date(now);
  
  switch (period) {
    case '1h':
      startDate.setHours(now.getHours() - 1);
      break;
    case '24h':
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
    default:
      startDate.setHours(now.getHours() - 24);
  }

    // Get analytics data - REFACTORED: Using service functions
    console.log('[Analytics] Starting database queries with period:', period, 'startDate:', startDate);
    const [
      realTimeMetrics,
      totalUsers,
      activeUsers,
      modelUsage,
      timeSeriesData,
      businessUnitBreakdown,
      documentMetrics
    ] = await Promise.all([
      // REFACTORED: Using getRealTimeMetrics() service
      getRealTimeMetrics(startDate),
      User.countDocuments(),
      User.countDocuments({ lastLoginIP: { $exists: true } }),
      // REFACTORED: Using getModelUsageBreakdown() service
      getModelUsageBreakdown(startDate),
      // REFACTORED: Using getTimeSeriesData() service - generates daily time series
      getTimeSeriesData(startDate, '%Y-%m-%d'),
      // REFACTORED: Using getBusinessUnitBreakdown() service
      getBusinessUnitBreakdown(startDate),
      // Get document/file upload metrics (custom aggregation for specific models)
      CompanyUsage.aggregate([
        {
          $match: {
            requestTime: { $gte: startDate },
            model: { $in: ['file-upload', 'document-embedding', 'rag-process'] }
          }
        },
        {
          $group: {
            _id: null,
            totalDocuments: { $sum: 1 },
            totalSize: { $sum: '$metadata.fileSize' }
          }
        }
      ])
    ]);

    console.log('[Analytics] Database queries completed successfully');

    // Process the aggregated metrics - REFACTORED: Service returns object directly (not array)
    console.log('[Analytics] Processing metrics...', { realTimeMetrics, modelUsage: modelUsage?.length || 0 });
    const metrics = realTimeMetrics || {
      totalRequests: 0,
      totalCost: 0,
      totalTokens: 0,
      averageLatency: 0,
      errorCount: 0
    };

    // Extract document metrics
    const docMetrics = documentMetrics[0] || { totalDocuments: 0, totalSize: 0 };
    
    console.log('[Analytics] Sending response with data...');
    console.log('[Analytics] Document metrics:', docMetrics);
    
    // Format response to match what AnalyticsView.tsx expects - SAME AS OVERVIEW
    res.json({
      success: true,
      data: {
        usageMetrics: {
          totalRequests: metrics.totalRequests,
          totalUsers: totalUsers,
          averageSessionTime: 0, // Not tracked yet
          peakHours: [] // Not calculated yet
        },
        costAnalysis: {
          totalSpend: metrics.totalCost,
          averageCostPerRequest: metrics.totalRequests > 0 ? (metrics.totalCost / metrics.totalRequests) : 0,
          monthlyTrend: 0, // Not calculated yet
          topSpendingBusinessUnits: businessUnitBreakdown.slice(0, 5).map(item => ({
            name: item._id || item.name || 'Unknown',
            amount: item.totalCost || item.cost || 0,
            requests: item.totalRequests || item.requests || 0
          })),
          topSpendingDepartments: businessUnitBreakdown.slice(0, 5).map(item => ({
            name: item._id || item.name || 'Unknown',
            amount: item.totalCost || item.cost || 0,
            requests: item.totalRequests || item.requests || 0
          }))
        },
        performanceMetrics: {
          averageLatency: metrics.averageLatency || 0,
          successRate: metrics.totalRequests > 0 ? ((metrics.totalRequests - metrics.errorCount) / metrics.totalRequests * 100) : 100,
          errorRate: metrics.totalRequests > 0 ? (metrics.errorCount / metrics.totalRequests * 100) : 0,
          uptime: 99.9 // Default value
        },
        enterpriseMetrics: {
          totalDocuments: docMetrics.totalDocuments, // ✅ Now tracking file uploads!
          averageEngagementRate: 0, // Not calculated yet
          monthlyGrowth: 0, // Not calculated yet
          topActiveBusinessUnits: businessUnitBreakdown.slice(0, 5).map(item => ({
            name: item._id || item.name || 'Unknown',
            requests: item.totalRequests || item.requests || 0,
            users: 0 // Note: Service doesn't track user count
          }))
        },
        universityMetrics: {
          totalDocuments: docMetrics.totalDocuments, // ✅ Now tracking file uploads!
          averageEngagementRate: 0, // Not calculated yet
          monthlyGrowth: 0, // Not calculated yet
          topActiveDepartments: businessUnitBreakdown.slice(0, 5).map(item => ({
            name: item._id || item.name || 'Unknown',
            requests: item.totalRequests || item.requests || 0,
            users: 0 // Note: Service doesn't track user count
          }))
        },
        timeSeriesData: timeSeriesData.map(item => ({
          date: item.date, // Already formatted as string by service
          requests: item.requestCount || item.requests || 0,
          users: 0, // Note: Service doesn't track users in time series, would need enhancement
          cost: item.totalCost || item.cost || 0
        })),
        businessUnitBreakdown: businessUnitBreakdown.map(item => ({
          name: item._id || item.name || 'Unknown',
          value: item.totalCost || item.cost || 0,
          requests: item.totalRequests || item.requests || 0,
          users: 0 // Note: Service doesn't track user count in businessUnit breakdown
        })),
        departmentBreakdown: businessUnitBreakdown.map(item => ({
          name: item._id || item.name || 'Unknown',
          value: item.totalCost || item.cost || 0,
          requests: item.totalRequests || item.requests || 0,
          users: 0 // Note: Service doesn't track user count in businessUnit breakdown
        }))
      }
    });
}));

// GET /api/Enterprise/admin/analytics/usage - Usage analytics
router.get('/usage', asyncHandler(async (req, res) => {
  const {
    timeframe = '24h',
    groupBy = 'day',
    businessUnits,
    models,
    startDate,
    endDate
  } = req.query;

  // Validate timeframe
  const validTimeframes = ['1h', '24h', '7d', '30d', '90d'];
  if (!validTimeframes.includes(timeframe)) {
    throw new ValidationError(`Invalid timeframe. Must be one of: ${validTimeframes.join(', ')}`, {
      received: timeframe,
      validOptions: validTimeframes
    });
  }

  // Validate groupBy
  const validGroupBy = ['hour', 'day', 'month'];
  if (!validGroupBy.includes(groupBy)) {
    throw new ValidationError(`Invalid groupBy. Must be one of: ${validGroupBy.join(', ')}`, {
      received: groupBy,
      validOptions: validGroupBy
    });
  }

  // Validate date range if provided
  if (startDate && endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    if (isNaN(start.getTime())) {
      throw new ValidationError('Invalid startDate format', {
        received: startDate,
        expected: 'ISO 8601 date string (e.g., 2025-01-01)'
      });
    }
    
    if (isNaN(end.getTime())) {
      throw new ValidationError('Invalid endDate format', {
        received: endDate,
        expected: 'ISO 8601 date string (e.g., 2025-01-31)'
      });
    }
    
    if (start > end) {
      throw new ValidationError('startDate must be before endDate', {
        startDate: start.toISOString(),
        endDate: end.toISOString()
      });
    }
    
    if (end > new Date()) {
      throw new ValidationError('endDate cannot be in the future', {
        endDate: end.toISOString(),
        now: new Date().toISOString()
      });
    }
  }

  const timeFilter = buildTimeFilter(timeframe, startDate, endDate);

  const matchCriteria = {
    requestTime: timeFilter
  };

  if (businessUnits) {
    matchCriteria.businessUnit = { $in: businessUnits.split(',').map(bu => bu.trim()) };
  }

  if (models) {
    matchCriteria.model = { $in: models.split(',').map(m => m.trim()) };
  }

    const pipeline = [
      { $match: matchCriteria },
      {
        $group: {
          _id: getGroupByExpression(groupBy),
          totalRequests: { $sum: 1 },
          totalTokens: { $sum: '$tokensUsed.total' },
          totalCost: { $sum: '$cost.total' },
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
          period: '$_id',
          totalRequests: 1,
          totalTokens: 1,
          totalCost: { $round: ['$totalCost', 4] },
          avgLatency: { $round: ['$avgLatency', 2] },
          successRate: {
            $round: [
              { $multiply: [
                { $divide: ['$successCount', '$totalRequests'] },
                100
              ]}, 2
            ]
          },
          errorRate: {
            $round: [
              { $multiply: [
                { $divide: ['$errorCount', '$totalRequests'] },
                100
              ]}, 2
            ]
          }
        }
      }
    ];

    const usageData = await CompanyUsage.aggregate(pipeline);

    // Get top models and departments
    const [topModels, topDepartments] = await Promise.all([
      getTopModels(matchCriteria),
      getTopBusinessUnits(matchCriteria)
    ]);

    res.json({
      success: true,
      data: {
        usage: usageData,
        topModels,
        topDepartments,
        timeframe,
        groupBy,
        generatedAt: new Date().toISOString()
      }
    });
}));

// GET /api/Enterprise/admin/analytics/costs - Cost analysis
router.get('/costs', asyncHandler(async (req, res) => {
  const { timeframe = '30d', breakdown = 'businessUnit' } = req.query;
  
  // Validate timeframe
  const validTimeframes = ['1h', '24h', '7d', '30d', '90d'];
  if (!validTimeframes.includes(timeframe)) {
    throw new ValidationError(`Invalid timeframe. Must be one of: ${validTimeframes.join(', ')}`, {
      received: timeframe,
      validOptions: validTimeframes
    });
  }
  
  // Validate breakdown
  const validBreakdowns = ['businessUnit', 'model'];
  if (!validBreakdowns.includes(breakdown)) {
    throw new ValidationError(`Invalid breakdown. Must be one of: ${validBreakdowns.join(', ')}`, {
      received: breakdown,
      validOptions: validBreakdowns
    });
  }
  
  const timeFilter = buildTimeFilter(timeframe);

    // REFACTORED: Using getCostBreakdown() service
    const costAnalysisRaw = await getCostBreakdown(
      timeFilter.$gte,
      breakdown === 'businessUnit' ? 'businessUnit' : 'model'
    );

    // Format to match expected response structure
    const costAnalysis = costAnalysisRaw.map(item => ({
      name: item._id,
      totalCost: parseFloat((item.totalCost || 0).toFixed(4)),
      totalTokens: item.totalTokens || 0,
      requestCount: item.requestCount || 0,
      avgCostPerRequest: parseFloat((item.avgCostPerRequest || 0).toFixed(6)),
      costPerToken: item.totalTokens > 0 ? parseFloat(((item.totalCost || 0) / item.totalTokens).toFixed(8)) : 0
    }));

    res.json({
      success: true,
      data: {
        costBreakdown: costAnalysis,
        breakdown,
        timeframe,
        generatedAt: new Date().toISOString()
      }
    });
}));

// GET /api/Enterprise/admin/analytics/realtime - Real-time metrics
// REFACTORED: Using getRealTimeMetrics(), getModelUsageBreakdown(), getBusinessUnitBreakdown() services
router.get('/realtime', asyncHandler(async (req, res) => {
  const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const lastHour = new Date(Date.now() - 60 * 60 * 1000);

  const [dailyMetrics, hourlyMetrics, topModels, topDepartments] = await Promise.all([
    getRealTimeMetrics(last24Hours),
    getRealTimeMetrics(lastHour),
    getModelUsageBreakdown(last24Hours),
    getBusinessUnitBreakdown(last24Hours)
  ]);

  // Format topModels to match expected structure
  const formattedTopModels = topModels.slice(0, 5).map(model => ({
    _id: model._id,
    requests: model.usage || 0,
    cost: model.totalCost || 0
  }));

  // Format topDepartments to match expected structure
  const formattedTopDepartments = topDepartments.slice(0, 5).map(dept => ({
    _id: dept._id,
    requests: dept.totalRequests || 0,
    cost: dept.totalCost || 0
  }));

  res.json({
    success: true,
    data: {
      daily: {
        ...dailyMetrics,
        successRate: dailyMetrics.totalRequests > 0 ?
          ((dailyMetrics.totalRequests - dailyMetrics.errorCount) / dailyMetrics.totalRequests) : 1
      },
      hourly: {
        requests: hourlyMetrics.totalRequests || 0
      },
      topModels: formattedTopModels,
      topDepartments: formattedTopDepartments,
      timestamp: new Date().toISOString()
    }
  });
}));

// Helper functions
function buildTimeFilter(timeframe, startDate, endDate) {
  if (startDate && endDate) {
    return { $gte: new Date(startDate), $lte: new Date(endDate) };
  }

  const now = new Date();
  const timeMap = {
    '1h': 1 * 60 * 60 * 1000,
    '24h': 24 * 60 * 60 * 1000,
    '7d': 7 * 24 * 60 * 60 * 1000,
    '30d': 30 * 24 * 60 * 60 * 1000,
    '90d': 90 * 24 * 60 * 60 * 1000
  };

  const milliseconds = timeMap[timeframe] || timeMap['24h'];
  return { $gte: new Date(now.getTime() - milliseconds) };
}

function getGroupByExpression(groupBy) {
  const expressions = {
    hour: {
      year: { $year: '$requestTime' },
      month: { $month: '$requestTime' },
      day: { $dayOfMonth: '$requestTime' },
      hour: { $hour: '$requestTime' }
    },
    day: {
      year: { $year: '$requestTime' },
      month: { $month: '$requestTime' },
      day: { $dayOfMonth: '$requestTime' }
    },
    month: {
      year: { $year: '$requestTime' },
      month: { $month: '$requestTime' }
    }
  };

  return expressions[groupBy] || expressions.day;
}

// REFACTORED: Using service functions instead of inline aggregations
async function getTopModels(matchCriteria) {
  // Extract startDate from matchCriteria
  const startDate = matchCriteria.requestTime?.$gte || new Date(Date.now() - 24 * 60 * 60 * 1000);

  // Build additional filters (excluding requestTime which is handled by service)
  const additionalFilters = { ...matchCriteria };
  delete additionalFilters.requestTime;

  const models = await getCostBreakdown(startDate, 'model', additionalFilters);
  return models.slice(0, 10);
}

async function getTopBusinessUnits(matchCriteria) {
  // Extract startDate from matchCriteria
  const startDate = matchCriteria.requestTime?.$gte || new Date(Date.now() - 24 * 60 * 60 * 1000);

  // Build additional filters (excluding requestTime which is handled by service)
  const additionalFilters = { ...matchCriteria };
  delete additionalFilters.requestTime;

  const businessUnits = await getCostBreakdown(startDate, 'businessUnit', additionalFilters);
  return businessUnits.slice(0, 10);
}

// Export analytics data to Excel
router.get('/export', asyncHandler(async (req, res) => {
  const {
    timeframe = '30d',
    businessUnits,
    models,
    startDate,
    endDate,
    format = 'xlsx'
  } = req.query;

  // Validate timeframe
  const validTimeframes = ['1h', '24h', '7d', '30d', '90d'];
  if (!validTimeframes.includes(timeframe)) {
    throw new ValidationError(`Invalid timeframe. Must be one of: ${validTimeframes.join(', ')}`, {
      received: timeframe,
      validOptions: validTimeframes
    });
  }

  // Validate format
  const validFormats = ['xlsx', 'json'];
  if (!validFormats.includes(format)) {
    throw new ValidationError(`Invalid format. Must be one of: ${validFormats.join(', ')}`, {
      received: format,
      validOptions: validFormats
    });
  }

  // Validate date range if provided
  if (startDate && endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    if (isNaN(start.getTime())) {
      throw new ValidationError('Invalid startDate format', {
        received: startDate,
        expected: 'ISO 8601 date string'
      });
    }
    
    if (isNaN(end.getTime())) {
      throw new ValidationError('Invalid endDate format', {
        received: endDate,
        expected: 'ISO 8601 date string'
      });
    }
    
    if (start > end) {
      throw new ValidationError('startDate must be before endDate', {
        startDate: start.toISOString(),
        endDate: end.toISOString()
      });
    }
  }

  const timeFilter = buildTimeFilter(timeframe, startDate, endDate);

    const matchCriteria = {
      requestTime: timeFilter
    };

    if (businessUnits) {
      matchCriteria.businessUnit = { $in: businessUnits.split(',') };
    }

    if (models) {
      matchCriteria.model = { $in: models.split(',') };
    }

    // Get comprehensive analytics data - REFACTORED: Using service functions
    const filterStartDate = matchCriteria.requestTime?.$gte || timeFilter.$gte;
    const additionalFilters = { ...matchCriteria };
    delete additionalFilters.requestTime;

    const [usageData, costData, topBusinessUnits, topModels, dailyTrends] = await Promise.all([
      CompanyUsage.find(matchCriteria)
        .select('businessUnit model tokensUsed cost requestTime success latency')
        .sort({ requestTime: -1 })
        .limit(1000),

      // REFACTORED: Using getCostSummary() service
      getCostSummary(filterStartDate, additionalFilters).then(summary => [summary]),

      getTopBusinessUnits(matchCriteria),

      // REFACTORED: Using getTopModels() which now uses service
      getTopModels(matchCriteria),

      // REFACTORED: Using getTimeSeriesData() service
      getTimeSeriesData(filterStartDate, '%Y-%m-%d', additionalFilters).then(data =>
        data.map(item => ({
          _id: item.date,
          totalCost: item.totalCost,
          totalTokens: item.totalTokens,
          requestCount: item.requestCount
        }))
      )
    ]);

    if (format === 'xlsx') {
      const ExcelJS = require('exceljs');
      const workbook = new ExcelJS.Workbook();
      
      // Summary worksheet
      const summarySheet = workbook.addWorksheet('Analytics Summary');
      summarySheet.columns = [
        { header: 'Metric', key: 'metric', width: 25 },
        { header: 'Value', key: 'value', width: 20 },
        { header: 'Description', key: 'description', width: 40 }
      ];

      // Add summary data
      const summary = costData[0] || {};
      const summaryData = [
        { metric: 'Total Requests', value: summary.totalRequests || 0, description: 'Total number of AI requests' },
        { metric: 'Total Cost', value: `$${(summary.totalCost || 0).toFixed(2)}`, description: 'Total cost in USD' },
        { metric: 'Total Tokens', value: (summary.totalTokens || 0).toLocaleString(), description: 'Total tokens processed' },
        { metric: 'Success Rate', value: `${((summary.successCount / (summary.totalRequests || 1)) * 100).toFixed(1)}%`, description: 'Percentage of successful requests' },
        { metric: 'Average Latency', value: `${(summary.avgLatency || 0).toFixed(0)}ms`, description: 'Average response time' },
        { metric: 'Export Date', value: new Date().toLocaleDateString(), description: 'Date when this report was generated' }
      ];

      summarySheet.addRows(summaryData);
      
      // Style the summary sheet
      summarySheet.getRow(1).font = { bold: true };
      summarySheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F3FF' } };

      // Usage Details worksheet
      const usageSheet = workbook.addWorksheet('Usage Details');
      usageSheet.columns = [
        { header: 'Date', key: 'date', width: 15 },
        { header: 'Business Unit', key: 'businessUnit', width: 20 },
        { header: 'Model', key: 'model', width: 25 },
        { header: 'Tokens Used', key: 'tokens', width: 15 },
        { header: 'Cost ($)', key: 'cost', width: 12 },
        { header: 'Success', key: 'success', width: 10 },
        { header: 'Latency (ms)', key: 'latency', width: 15 }
      ];

      const usageRows = usageData.map(usage => ({
        date: new Date(usage.requestTime).toLocaleDateString(),
        businessUnit: usage.businessUnit || 'Unknown',
        model: usage.model,
        tokens: usage.tokensUsed?.total || 0,
        cost: usage.cost?.total?.toFixed(4) || 0,
        success: usage.success ? 'Yes' : 'No',
        latency: usage.latency || 0
      }));

      usageSheet.addRows(usageRows);
      
      // Style the usage sheet
      usageSheet.getRow(1).font = { bold: true };
      usageSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F3FF' } };

      // Top Business Units worksheet
      const deptSheet = workbook.addWorksheet('Top Business Units');
      deptSheet.columns = [
        { header: 'Business Unit', key: 'businessUnit', width: 25 },
        { header: 'Total Cost ($)', key: 'cost', width: 15 },
        { header: 'Total Tokens', key: 'tokens', width: 15 },
        { header: 'Total Requests', key: 'requests', width: 15 }
      ];

      const deptRows = topBusinessUnits.map(dept => ({
        businessUnit: dept._id || 'Unknown',
        cost: dept.totalCost?.toFixed(2) || 0,
        tokens: dept.totalTokens?.toLocaleString() || 0,
        requests: dept.requestCount || 0
      }));

      deptSheet.addRows(deptRows);

      // Style the business unit sheet
      deptSheet.getRow(1).font = { bold: true };
      deptSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F3FF' } };

      // Top Models worksheet
      const modelsSheet = workbook.addWorksheet('Top Models');
      modelsSheet.columns = [
        { header: 'Model', key: 'model', width: 30 },
        { header: 'Total Cost ($)', key: 'cost', width: 15 },
        { header: 'Total Tokens', key: 'tokens', width: 15 },
        { header: 'Total Requests', key: 'requests', width: 15 }
      ];

      const modelRows = topModels.map(model => ({
        model: model._id || 'Unknown',
        cost: model.totalCost?.toFixed(2) || 0,
        tokens: model.totalTokens?.toLocaleString() || 0,
        requests: model.requestCount || 0
      }));

      modelsSheet.addRows(modelRows);
      
      // Style the models sheet
      modelsSheet.getRow(1).font = { bold: true };
      modelsSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F3FF' } };

      // Daily Trends worksheet
      const trendsSheet = workbook.addWorksheet('Daily Trends');
      trendsSheet.columns = [
        { header: 'Date', key: 'date', width: 15 },
        { header: 'Total Cost ($)', key: 'cost', width: 15 },
        { header: 'Total Tokens', key: 'tokens', width: 15 },
        { header: 'Total Requests', key: 'requests', width: 15 }
      ];

      const trendRows = dailyTrends.map(trend => ({
        date: trend._id,
        cost: trend.totalCost?.toFixed(2) || 0,
        tokens: trend.totalTokens?.toLocaleString() || 0,
        requests: trend.requestCount || 0
      }));

      trendsSheet.addRows(trendRows);
      
      // Style the trends sheet
      trendsSheet.getRow(1).font = { bold: true };
      trendsSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F3FF' } };

      // Set response headers
      const filename = `Company-analytics-${new Date().toISOString().split('T')[0]}.xlsx`;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

      // Write to response
      await workbook.xlsx.write(res);
      res.end();

    } else {
      // Return JSON format
      res.json({
        success: true,
        data: {
          summary: costData[0] || {},
          usageDetails: usageData,
          topDepartments,
          topModels,
          dailyTrends
        },
        metadata: {
          timeframe,
          filters: { businessUnits, models },
          exportedAt: new Date().toISOString(),
          totalRecords: usageData.length
        }
      });
    }
}));

module.exports = router;