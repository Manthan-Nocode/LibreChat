const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const { UniversityUsage, UniversityBudget, Department } = require('../../models/university');

const router = express.Router();

router.use(requireJwtAuth);
router.use(checkAdminOrHigher);

// GET /api/university/admin/analytics/usage - Usage analytics
router.get('/usage', async (req, res) => {
  try {
    const {
      timeframe = '24h',
      groupBy = 'day',
      departments,
      models,
      startDate,
      endDate
    } = req.query;

    const timeFilter = buildTimeFilter(timeframe, startDate, endDate);

    const matchCriteria = {
      requestTime: timeFilter
    };

    if (departments) {
      matchCriteria.department = { $in: departments.split(',') };
    }

    if (models) {
      matchCriteria.model = { $in: models.split(',') };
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

    const usageData = await UniversityUsage.aggregate(pipeline);

    // Get top models and departments
    const [topModels, topDepartments] = await Promise.all([
      getTopModels(matchCriteria),
      getTopDepartments(matchCriteria)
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

  } catch (error) {
    console.error('Analytics usage error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch usage analytics'
    });
  }
});

// GET /api/university/admin/analytics/costs - Cost analysis
router.get('/costs', async (req, res) => {
  try {
    const { timeframe = '30d', breakdown = 'department' } = req.query;
    const timeFilter = buildTimeFilter(timeframe);

    const costAnalysis = await UniversityUsage.aggregate([
      {
        $match: {
          requestTime: timeFilter
        }
      },
      {
        $group: {
          _id: breakdown === 'department' ? '$department' : '$model',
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
            $round: [{ $divide: ['$totalCost', '$totalTokens'] }, 8]
          }
        }
      },
      { $sort: { totalCost: -1 } }
    ]);

    res.json({
      success: true,
      data: {
        costBreakdown: costAnalysis,
        breakdown,
        timeframe,
        generatedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Cost analytics error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch cost analytics'
    });
  }
});

// GET /api/university/admin/analytics/realtime - Real-time metrics
router.get('/realtime', async (req, res) => {
  try {
    const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const lastHour = new Date(Date.now() - 60 * 60 * 1000);

    const [dailyMetrics, hourlyMetrics, topModels, topDepartments] = await Promise.all([
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: last24Hours } } },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: 1 },
            totalCost: { $sum: '$cost.total' },
            totalTokens: { $sum: '$tokensUsed.total' },
            avgLatency: { $avg: '$latency' },
            successRate: {
              $avg: { $cond: [{ $eq: ['$success', true] }, 1, 0] }
            }
          }
        }
      ]),
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: lastHour } } },
        {
          $group: {
            _id: null,
            requests: { $sum: 1 }
          }
        }
      ]),
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: last24Hours } } },
        {
          $group: {
            _id: '$model',
            requests: { $sum: 1 },
            cost: { $sum: '$cost.total' }
          }
        },
        { $sort: { requests: -1 } },
        { $limit: 5 }
      ]),
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: last24Hours } } },
        {
          $group: {
            _id: '$department',
            requests: { $sum: 1 },
            cost: { $sum: '$cost.total' }
          }
        },
        { $sort: { requests: -1 } },
        { $limit: 5 }
      ])
    ]);

    res.json({
      success: true,
      data: {
        daily: dailyMetrics[0] || {},
        hourly: hourlyMetrics[0] || {},
        topModels,
        topDepartments,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Real-time analytics error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch real-time analytics'
    });
  }
});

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

async function getTopModels(matchCriteria) {
  return await UniversityUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: '$model',
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        requestCount: { $sum: 1 }
      }
    },
    { $sort: { totalCost: -1 } },
    { $limit: 10 }
  ]);
}

async function getTopDepartments(matchCriteria) {
  return await UniversityUsage.aggregate([
    { $match: matchCriteria },
    {
      $group: {
        _id: '$department',
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        requestCount: { $sum: 1 }
      }
    },
    { $sort: { totalCost: -1 } },
    { $limit: 10 }
  ]);
}

// Export analytics data to Excel
router.get('/export', async (req, res) => {
  try {
    const {
      timeframe = '30d',
      departments,
      models,
      startDate,
      endDate,
      format = 'xlsx'
    } = req.query;

    const timeFilter = buildTimeFilter(timeframe, startDate, endDate);
    
    const matchCriteria = {
      requestTime: timeFilter
    };

    if (departments) {
      matchCriteria.department = { $in: departments.split(',') };
    }

    if (models) {
      matchCriteria.model = { $in: models.split(',') };
    }

    // Get comprehensive analytics data
    const [usageData, costData, topDepartments, topModels, dailyTrends] = await Promise.all([
      UniversityUsage.find(matchCriteria)
        .select('department model tokensUsed cost requestTime success latency')
        .sort({ requestTime: -1 })
        .limit(1000),
      
      UniversityUsage.aggregate([
        { $match: matchCriteria },
        {
          $group: {
            _id: null,
            totalCost: { $sum: '$cost.total' },
            totalTokens: { $sum: '$tokensUsed.total' },
            totalRequests: { $sum: 1 },
            avgLatency: { $avg: '$latency' },
            successCount: { $sum: { $cond: [{ $eq: ['$success', true] }, 1, 0] } }
          }
        }
      ]),

      getTopDepartments(matchCriteria),
      
      UniversityUsage.aggregate([
        { $match: matchCriteria },
        {
          $group: {
            _id: '$model',
            totalCost: { $sum: '$cost.total' },
            totalTokens: { $sum: '$tokensUsed.total' },
            requestCount: { $sum: 1 }
          }
        },
        { $sort: { requestCount: -1 } },
        { $limit: 10 }
      ]),

      UniversityUsage.aggregate([
        { $match: matchCriteria },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$requestTime' } },
            totalCost: { $sum: '$cost.total' },
            totalTokens: { $sum: '$tokensUsed.total' },
            requestCount: { $sum: 1 }
          }
        },
        { $sort: { '_id': 1 } }
      ])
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
        { header: 'Department', key: 'department', width: 20 },
        { header: 'Model', key: 'model', width: 25 },
        { header: 'Tokens Used', key: 'tokens', width: 15 },
        { header: 'Cost ($)', key: 'cost', width: 12 },
        { header: 'Success', key: 'success', width: 10 },
        { header: 'Latency (ms)', key: 'latency', width: 15 }
      ];

      const usageRows = usageData.map(usage => ({
        date: new Date(usage.requestTime).toLocaleDateString(),
        department: usage.department || 'Unknown',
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

      // Top Departments worksheet
      const deptSheet = workbook.addWorksheet('Top Departments');
      deptSheet.columns = [
        { header: 'Department', key: 'department', width: 25 },
        { header: 'Total Cost ($)', key: 'cost', width: 15 },
        { header: 'Total Tokens', key: 'tokens', width: 15 },
        { header: 'Total Requests', key: 'requests', width: 15 }
      ];

      const deptRows = topDepartments.map(dept => ({
        department: dept._id || 'Unknown',
        cost: dept.totalCost?.toFixed(2) || 0,
        tokens: dept.totalTokens?.toLocaleString() || 0,
        requests: dept.requestCount || 0
      }));

      deptSheet.addRows(deptRows);
      
      // Style the department sheet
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
      const filename = `university-analytics-${new Date().toISOString().split('T')[0]}.xlsx`;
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
          filters: { departments, models },
          exportedAt: new Date().toISOString(),
          totalRecords: usageData.length
        }
      });
    }

  } catch (error) {
    console.error('Analytics export error:', error);
    res.status(500).json({
      success: false,
      error: 'Analytics export failed',
      message: error.message
    });
  }
});

module.exports = router;