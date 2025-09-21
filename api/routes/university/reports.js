const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const { UniversityReport, UniversityUsage, UniversityBudget, Department } = require('../../models/university');
const ExcelJS = require('exceljs');
const fs = require('fs').promises;
const path = require('path');

const router = express.Router();

router.use(requireJwtAuth);
router.use(checkAdminOrHigher);

// GET /api/university/admin/reports - List all reports
router.get('/', async (req, res) => {
  try {
    const universityId = req.user.universityId;

    const reports = await UniversityReport.find({ universityId })
      .populate('createdBy', 'firstName lastName email')
      .sort({ createdAt: -1 })
      .limit(50);

    const reportTemplates = [
      {
        id: 'usage-summary',
        name: 'Usage Summary Report',
        type: 'usage',
        description: 'Comprehensive overview of AI model usage across departments',
        fields: ['totalRequests', 'totalTokens', 'totalCost', 'topModels', 'topDepartments']
      },
      {
        id: 'cost-analysis',
        name: 'Cost Analysis Report',
        type: 'cost',
        description: 'Detailed cost breakdown by department, model, and time period',
        fields: ['departmentCosts', 'modelCosts', 'userCosts', 'trends']
      },
      {
        id: 'compliance-audit',
        name: 'Compliance Audit Report',
        type: 'compliance',
        description: 'Security and compliance monitoring report',
        fields: ['accessLogs', 'securityEvents', 'policyViolations']
      },
      {
        id: 'performance-metrics',
        name: 'Performance Metrics Report',
        type: 'performance',
        description: 'System performance and latency analysis',
        fields: ['responseTime', 'errorRates', 'availability']
      },
      {
        id: 'user-activity',
        name: 'User Activity Report',
        type: 'audit',
        description: 'Detailed user activity and engagement metrics',
        fields: ['activeUsers', 'sessionDuration', 'featureUsage']
      }
    ];

    res.json({
      success: true,
      data: {
        reports,
        templates: reportTemplates,
        totalCount: reports.length
      }
    });

  } catch (error) {
    console.error('Reports list error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch reports'
    });
  }
});

// POST /api/university/admin/reports - Create new report
router.post('/', async (req, res) => {
  try {
    const universityId = req.user.universityId;
    const {
      name,
      type,
      parameters,
      schedule,
      output
    } = req.body;

    if (!name || !type) {
      return res.status(400).json({
        success: false,
        error: 'Name and type are required'
      });
    }

    const newReport = new UniversityReport({
      universityId,
      name,
      type,
      parameters: {
        dateRange: parameters?.dateRange || {
          start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          end: new Date()
        },
        filters: parameters?.filters || {},
        groupBy: parameters?.groupBy || ['day'],
        metrics: parameters?.metrics || []
      },
      schedule: {
        frequency: schedule?.frequency || 'once',
        enabled: schedule?.enabled || false,
        nextRun: schedule?.frequency !== 'once' ? calculateNextRun(schedule?.frequency) : null
      },
      output: {
        format: output?.format || 'json',
        destination: output?.destination || 'download'
      },
      createdBy: req.user.id
    });

    await newReport.save();

    if (newReport.schedule.frequency === 'once') {
      const reportData = await generateReportData(newReport);
      newReport.lastRun = {
        timestamp: new Date(),
        status: 'completed',
        recordCount: Array.isArray(reportData) ? reportData.length : 1,
        duration: Date.now() - newReport.createdAt.getTime()
      };
      await newReport.save();
    }

    res.status(201).json({
      success: true,
      data: newReport
    });

  } catch (error) {
    console.error('Create report error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create report'
    });
  }
});

// GET /api/university/admin/reports/bulk-export - Bulk export all reports
router.get('/bulk-export', async (req, res) => {
  try {
    const { format = 'xlsx' } = req.query;
    const universityId = req.user.universityId;

    // Get all reports for the university
    const reports = await UniversityReport.find({ universityId })
      .sort({ createdAt: -1 });

    const workbook = new ExcelJS.Workbook();

    // Create a summary sheet
    const summarySheet = workbook.addWorksheet('Report Summary');
    summarySheet.columns = [
      { header: 'Report Name', key: 'name' },
      { header: 'Type', key: 'type' },
      { header: 'Status', key: 'status' },
      { header: 'Created Date', key: 'createdAt' },
      { header: 'Last Run', key: 'lastRun' },
      { header: 'Schedule', key: 'schedule' }
    ];

    const summaryData = reports.map(report => ({
      name: report.name,
      type: report.type,
      status: report.lastRun ? 'Completed' : 'Pending',
      createdAt: report.createdAt.toLocaleDateString(),
      lastRun: report.lastRun ? report.lastRun.timestamp.toLocaleDateString() : 'Never',
      schedule: report.schedule.frequency
    }));

    summarySheet.addRows(summaryData);

    // Generate data for each report
    for (const report of reports) {
      if (report.lastRun) {
        try {
          const reportData = await generateReportData(report);
          const sheetName = report.name.substring(0, 31).replace(/[^a-zA-Z0-9]/g, '_');
          const worksheet = workbook.addWorksheet(sheetName);

          await addReportDataToWorksheet(worksheet, reportData, report.type);
        } catch (error) {
          console.error(`Error generating data for report ${report.name}:`, error);
        }
      }
    }

    const excelBuffer = await workbook.xlsx.writeBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="bulk_reports_export_${new Date().toISOString().split('T')[0]}.xlsx"`);
    res.send(excelBuffer);

  } catch (error) {
    console.error('Bulk export error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate bulk export'
    });
  }
});

// GET /api/university/admin/reports/:id/generate - Generate report data
router.get('/:id/generate', async (req, res) => {
  try {
    const { id } = req.params;
    const { format = 'xlsx' } = req.query;

    const report = await UniversityReport.findById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        error: 'Report not found'
      });
    }

    const startTime = Date.now();
    const reportData = await generateReportData(report);
    const duration = Date.now() - startTime;

    report.lastRun = {
      timestamp: new Date(),
      status: 'completed',
      recordCount: Array.isArray(reportData) ? reportData.length : 1,
      duration
    };
    await report.save();

    if (format === 'json') {
      res.json({
        success: true,
        data: reportData,
        metadata: {
          reportId: report._id,
          generatedAt: new Date().toISOString(),
          recordCount: Array.isArray(reportData) ? reportData.length : 1,
          duration
        }
      });
    } else if (format === 'csv') {
      const csvData = await generateCSV(reportData, report.type);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${report.name}.csv"`);
      res.send(csvData);
    } else if (format === 'xlsx') {
      const excelBuffer = await generateExcel(reportData, report.type, report.name);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${report.name}.xlsx"`);
      res.send(excelBuffer);
    }

  } catch (error) {
    console.error('Generate report error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate report'
    });
  }
});

// Report generation functions
async function generateReportData(report) {
  const { type, parameters, universityId } = report;

  const matchCriteria = {
    requestTime: {
      $gte: new Date(parameters.dateRange.start),
      $lte: new Date(parameters.dateRange.end)
    }
  };

  if (parameters.filters.departments?.length) {
    matchCriteria.department = { $in: parameters.filters.departments };
  }

  if (parameters.filters.models?.length) {
    matchCriteria.model = { $in: parameters.filters.models };
  }

  switch (type) {
    case 'usage':
      return await generateUsageReport(matchCriteria, parameters);
    case 'cost':
      return await generateCostReport(matchCriteria, parameters);
    case 'compliance':
      return await generateComplianceReport(matchCriteria, parameters);
    case 'performance':
      return await generatePerformanceReport(matchCriteria, parameters);
    case 'audit':
      return await generateAuditReport(matchCriteria, parameters);
    default:
      throw new Error(`Unknown report type: ${type}`);
  }
}

async function generateUsageReport(criteria, parameters) {
  const pipeline = [
    { $match: criteria },
    {
      $group: {
        _id: getGroupByExpression(parameters.groupBy[0]),
        totalRequests: { $sum: 1 },
        totalTokens: { $sum: '$tokensUsed.total' },
        totalCost: { $sum: '$cost.total' },
        uniqueUsers: { $addToSet: '$userId' },
        models: { $addToSet: '$model' },
        avgLatency: { $avg: '$latency' },
        successCount: { $sum: { $cond: [{ $eq: ['$success', true] }, 1, 0] } }
      }
    },
    {
      $project: {
        period: '$_id',
        totalRequests: 1,
        totalTokens: 1,
        totalCost: { $round: ['$totalCost', 4] },
        uniqueUsers: { $size: '$uniqueUsers' },
        uniqueModels: { $size: '$models' },
        avgLatency: { $round: ['$avgLatency', 2] },
        successRate: {
          $round: [
            { $multiply: [{ $divide: ['$successCount', '$totalRequests'] }, 100] },
            2
          ]
        }
      }
    },
    { $sort: { 'period': 1 } }
  ];

  const usageData = await UniversityUsage.aggregate(pipeline);

  const summary = await UniversityUsage.aggregate([
    { $match: criteria },
    {
      $group: {
        _id: null,
        totalRequests: { $sum: 1 },
        totalTokens: { $sum: '$tokensUsed.total' },
        totalCost: { $sum: '$cost.total' },
        avgLatency: { $avg: '$latency' },
        uniqueUsers: { $addToSet: '$userId' },
        uniqueModels: { $addToSet: '$model' }
      }
    }
  ]);

  return {
    summary: summary[0] || {},
    timeSeries: usageData,
    generatedAt: new Date()
  };
}

async function generateCostReport(criteria, parameters) {
  const pipeline = [
    { $match: criteria },
    {
      $group: {
        _id: '$model',
        totalCost: { $sum: '$cost.total' },
        inputCost: { $sum: '$cost.input' },
        outputCost: { $sum: '$cost.output' },
        totalTokens: { $sum: '$tokensUsed.total' },
        inputTokens: { $sum: '$tokensUsed.input' },
        outputTokens: { $sum: '$tokensUsed.output' },
        requestCount: { $sum: 1 },
        avgCostPerRequest: { $avg: '$cost.total' },
        avgCostPerToken: { $avg: { $divide: ['$cost.total', '$tokensUsed.total'] } }
      }
    },
    {
      $sort: { totalCost: -1 }
    },
    {
      $project: {
        model: '$_id',
        totalCost: { $round: ['$totalCost', 4] },
        inputCost: { $round: ['$inputCost', 4] },
        outputCost: { $round: ['$outputCost', 4] },
        totalTokens: 1,
        inputTokens: 1,
        outputTokens: 1,
        requestCount: 1,
        avgCostPerRequest: { $round: ['$avgCostPerRequest', 6] },
        avgCostPerToken: { $round: ['$avgCostPerToken', 8] },
        _id: 0
      }
    }
  ];

  const modelBreakdown = await UniversityUsage.aggregate(pipeline);

  // Department cost breakdown
  const departmentBreakdown = await UniversityUsage.aggregate([
    { $match: criteria },
    {
      $group: {
        _id: '$department',
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        requestCount: { $sum: 1 },
        uniqueUsers: { $addToSet: '$userId' }
      }
    },
    {
      $sort: { totalCost: -1 }
    },
    {
      $project: {
        department: '$_id',
        totalCost: { $round: ['$totalCost', 4] },
        totalTokens: 1,
        requestCount: 1,
        uniqueUsers: { $size: '$uniqueUsers' },
        _id: 0
      }
    }
  ]);

  // Daily cost trends
  const dailyTrends = await UniversityUsage.aggregate([
    { $match: criteria },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$requestTime' } },
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        requestCount: { $sum: 1 }
      }
    },
    {
      $sort: { '_id': 1 }
    }
  ]);

  const summary = await UniversityUsage.aggregate([
    { $match: criteria },
    {
      $group: {
        _id: null,
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        totalRequests: { $sum: 1 },
        uniqueUsers: { $addToSet: '$userId' },
        uniqueModels: { $addToSet: '$model' }
      }
    }
  ]);

  return {
    summary: summary[0] || {},
    modelBreakdown,
    departmentBreakdown,
    dailyTrends,
    generatedAt: new Date()
  };
}

async function generateComplianceReport(criteria, parameters) {
  // Security and compliance analysis
  const pipeline = [
    { $match: criteria },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: '%Y-%m-%d', date: '$requestTime' } },
          department: '$department',
          userRole: '$userRole'
        },
        totalRequests: { $sum: 1 },
        errorCount: {
          $sum: {
            $cond: [{ $ne: ['$success', true] }, 1, 0]
          }
        },
        quotaExceededCount: {
          $sum: {
            $cond: [{ $eq: ['$quotaExceeded', true] }, 1, 0]
          }
        },
        uniqueUsers: { $addToSet: '$userId' },
        avgLatency: { $avg: '$latency' }
      }
    },
    {
      $sort: { '_id.date': 1 }
    }
  ];

  const complianceData = await UniversityUsage.aggregate(pipeline);

  // Error analysis
  const errorAnalysis = await UniversityUsage.aggregate([
    { $match: { ...criteria, success: false } },
    {
      $group: {
        _id: '$errorCode',
        count: { $sum: 1 },
        users: { $addToSet: '$userId' }
      }
    },
    {
      $sort: { count: -1 }
    }
  ]);

  // Security events (failed requests with high frequency)
  const securityEvents = await UniversityUsage.aggregate([
    { $match: criteria },
    {
      $group: {
        _id: '$userId',
        requestCount: { $sum: 1 },
        errorCount: {
          $sum: {
            $cond: [{ $ne: ['$success', true] }, 1, 0]
          }
        },
        avgLatency: { $avg: '$latency' }
      }
    },
    {
      $match: {
        $or: [
          { requestCount: { $gt: 1000 } }, // High volume users
          { errorCount: { $gt: 100 } } // High error rate
        ]
      }
    }
  ]);

  return {
    complianceData,
    errorAnalysis,
    securityEvents,
    summary: {
      totalRecords: complianceData.length,
      errorRate: errorAnalysis.reduce((sum, err) => sum + err.count, 0),
      securityEventsCount: securityEvents.length
    },
    generatedAt: new Date()
  };
}

async function generatePerformanceReport(criteria, parameters) {
  // Performance metrics analysis
  const latencyAnalysis = await UniversityUsage.aggregate([
    { $match: criteria },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: '%Y-%m-%d', date: '$requestTime' } },
          model: '$model'
        },
        avgLatency: { $avg: '$latency' },
        minLatency: { $min: '$latency' },
        maxLatency: { $max: '$latency' },
        requestCount: { $sum: 1 },
        errorRate: {
          $avg: {
            $cond: [{ $ne: ['$success', true] }, 1, 0]
          }
        }
      }
    },
    {
      $sort: { '_id.date': 1 }
    }
  ]);

  // Model performance comparison
  const modelPerformance = await UniversityUsage.aggregate([
    { $match: criteria },
    {
      $group: {
        _id: '$model',
        avgLatency: { $avg: '$latency' },
        totalRequests: { $sum: 1 },
        errorRate: {
          $avg: {
            $cond: [{ $ne: ['$success', true] }, 1, 0]
          }
        },
        p95Latency: {
          $percentile: { p: [95], input: '$latency', method: 'approximate' }
        }
      }
    },
    {
      $sort: { avgLatency: 1 }
    }
  ]);

  // Department performance
  const departmentPerformance = await UniversityUsage.aggregate([
    { $match: criteria },
    {
      $group: {
        _id: '$department',
        avgLatency: { $avg: '$latency' },
        totalRequests: { $sum: 1 },
        uniqueUsers: { $size: { $addToSet: '$userId' } },
        successRate: {
          $avg: {
            $cond: [{ $eq: ['$success', true] }, 1, 0]
          }
        }
      }
    },
    {
      $sort: { avgLatency: 1 }
    }
  ]);

  return {
    latencyAnalysis,
    modelPerformance,
    departmentPerformance,
    summary: {
      overallAvgLatency: modelPerformance.reduce((sum, m) => sum + m.avgLatency, 0) / modelPerformance.length,
      totalRequests: modelPerformance.reduce((sum, m) => sum + m.totalRequests, 0),
      overallSuccessRate: modelPerformance.reduce((sum, m) => sum + (m.successRate * m.totalRequests), 0) / modelPerformance.reduce((sum, m) => sum + m.totalRequests, 0)
    },
    generatedAt: new Date()
  };
}

async function generateAuditReport(criteria, parameters) {
  // User activity audit
  const userActivity = await UniversityUsage.aggregate([
    { $match: criteria },
    {
      $group: {
        _id: '$userId',
        totalRequests: { $sum: 1 },
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        avgLatency: { $avg: '$latency' },
        modelsUsed: { $addToSet: '$model' },
        sessions: { $addToSet: '$sessionId' },
        lastActivity: { $max: '$requestTime' },
        firstActivity: { $min: '$requestTime' }
      }
    },
    {
      $sort: { totalRequests: -1 }
    }
  ]);

  // Session analysis
  const sessionAnalysis = await UniversityUsage.aggregate([
    { $match: criteria },
    {
      $group: {
        _id: '$sessionId',
        userId: { $first: '$userId' },
        requestCount: { $sum: 1 },
        totalCost: { $sum: '$cost.total' },
        duration: {
          $subtract: ['$requestTime', { $min: '$requestTime' }]
        },
        modelsUsed: { $addToSet: '$model' }
      }
    },
    {
      $sort: { requestCount: -1 }
    }
  ]);

  // Access patterns by time
  const accessPatterns = await UniversityUsage.aggregate([
    { $match: criteria },
    {
      $group: {
        _id: {
          hour: { $hour: '$requestTime' },
          dayOfWeek: { $dayOfWeek: '$requestTime' }
        },
        requestCount: { $sum: 1 },
        uniqueUsers: { $addToSet: '$userId' }
      }
    },
    {
      $sort: { '_id.dayOfWeek': 1, '_id.hour': 1 }
    }
  ]);

  return {
    userActivity,
    sessionAnalysis,
    accessPatterns,
    summary: {
      totalUsers: userActivity.length,
      totalSessions: sessionAnalysis.length,
      totalRequests: userActivity.reduce((sum, u) => sum + u.totalRequests, 0),
      peakActivityHour: getPeakHour(accessPatterns)
    },
    generatedAt: new Date()
  };
}

function getPeakHour(accessPatterns) {
  if (!accessPatterns.length) return null;

  const hourlyTotals = {};
  accessPatterns.forEach(pattern => {
    const hour = pattern._id.hour;
    hourlyTotals[hour] = (hourlyTotals[hour] || 0) + pattern.requestCount;
  });

  return Object.entries(hourlyTotals).reduce((max, [hour, count]) =>
    count > max.count ? { hour: parseInt(hour), count } : max,
    { hour: 0, count: 0 }
  );
}

async function generateCSV(data, reportType) {
  const { createObjectCsvStringifier } = require('csv-writer');

  let records = [];
  let header = [];

  switch (reportType) {
    case 'usage':
      header = [
        { id: 'period', title: 'Period' },
        { id: 'totalRequests', title: 'Total Requests' },
        { id: 'totalTokens', title: 'Total Tokens' },
        { id: 'totalCost', title: 'Total Cost ($)' },
        { id: 'uniqueUsers', title: 'Unique Users' },
        { id: 'avgLatency', title: 'Avg Latency (ms)' },
        { id: 'successRate', title: 'Success Rate (%)' }
      ];
      records = data.timeSeries || [];
      break;
    case 'cost':
      header = [
        { id: 'name', title: 'Name' },
        { id: 'totalCost', title: 'Total Cost ($)' },
        { id: 'totalTokens', title: 'Total Tokens' },
        { id: 'requestCount', title: 'Request Count' },
        { id: 'avgCostPerRequest', title: 'Avg Cost per Request ($)' }
      ];
      records = data.costBreakdown || [];
      break;
  }

  const csvStringifier = createObjectCsvStringifier({ header });
  return csvStringifier.getHeaderString() + csvStringifier.stringifyRecords(records);
}

async function addReportDataToWorksheet(worksheet, data, reportType) {
  switch (reportType) {
    case 'usage':
      worksheet.columns = [
        { header: 'Period', key: 'period' },
        { header: 'Total Requests', key: 'totalRequests' },
        { header: 'Total Tokens', key: 'totalTokens' },
        { header: 'Total Cost ($)', key: 'totalCost' },
        { header: 'Unique Users', key: 'uniqueUsers' },
        { header: 'Avg Latency (ms)', key: 'avgLatency' },
        { header: 'Success Rate (%)', key: 'successRate' }
      ];
      worksheet.addRows(data.timeSeries || []);
      break;
    case 'cost':
      worksheet.columns = [
        { header: 'Model/Department', key: 'name' },
        { header: 'Total Cost ($)', key: 'totalCost' },
        { header: 'Total Tokens', key: 'totalTokens' },
        { header: 'Request Count', key: 'requestCount' },
        { header: 'Avg Cost per Request ($)', key: 'avgCostPerRequest' }
      ];

      // Add model breakdown
      if (data.modelBreakdown) {
        worksheet.addRow({ name: '=== MODEL BREAKDOWN ===' });
        data.modelBreakdown.forEach(item => {
          worksheet.addRow({
            name: item.model,
            totalCost: item.totalCost,
            totalTokens: item.totalTokens,
            requestCount: item.requestCount,
            avgCostPerRequest: item.avgCostPerRequest
          });
        });
      }

      // Add department breakdown
      if (data.departmentBreakdown) {
        worksheet.addRow({ name: '=== DEPARTMENT BREAKDOWN ===' });
        data.departmentBreakdown.forEach(item => {
          worksheet.addRow({
            name: item.department,
            totalCost: item.totalCost,
            totalTokens: item.totalTokens,
            requestCount: item.requestCount,
            avgCostPerRequest: item.totalCost / item.requestCount
          });
        });
      }
      break;
    case 'compliance':
      worksheet.columns = [
        { header: 'Date', key: 'date' },
        { header: 'Department', key: 'department' },
        { header: 'Total Requests', key: 'totalRequests' },
        { header: 'Error Count', key: 'errorCount' },
        { header: 'Quota Exceeded', key: 'quotaExceededCount' },
        { header: 'Unique Users', key: 'uniqueUsers' },
        { header: 'Avg Latency (ms)', key: 'avgLatency' }
      ];
      worksheet.addRows(data.complianceData || []);
      break;
    case 'performance':
      worksheet.columns = [
        { header: 'Date', key: 'date' },
        { header: 'Model', key: 'model' },
        { header: 'Avg Latency (ms)', key: 'avgLatency' },
        { header: 'Min Latency (ms)', key: 'minLatency' },
        { header: 'Max Latency (ms)', key: 'maxLatency' },
        { header: 'Request Count', key: 'requestCount' },
        { header: 'Error Rate (%)', key: 'errorRate' }
      ];
      worksheet.addRows(data.latencyAnalysis || []);
      break;
    case 'audit':
      worksheet.columns = [
        { header: 'User ID', key: 'userId' },
        { header: 'Total Requests', key: 'totalRequests' },
        { header: 'Total Cost ($)', key: 'totalCost' },
        { header: 'Total Tokens', key: 'totalTokens' },
        { header: 'Avg Latency (ms)', key: 'avgLatency' },
        { header: 'Models Used', key: 'modelsUsed' },
        { header: 'Last Activity', key: 'lastActivity' },
        { header: 'First Activity', key: 'firstActivity' }
      ];
      const auditData = data.userActivity || [];
      auditData.forEach(item => {
        worksheet.addRow({
          ...item,
          modelsUsed: item.modelsUsed.join(', '),
          lastActivity: new Date(item.lastActivity).toLocaleDateString(),
          firstActivity: new Date(item.firstActivity).toLocaleDateString()
        });
      });
      break;
  }
}

async function generateExcel(data, reportType, reportName) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(reportName);

  await addReportDataToWorksheet(worksheet, data, reportType);

  return await workbook.xlsx.writeBuffer();
}

function calculateNextRun(frequency) {
  const now = new Date();
  switch (frequency) {
    case 'daily':
      return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    case 'weekly':
      return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    case 'monthly':
      const nextMonth = new Date(now);
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      return nextMonth;
    default:
      return null;
  }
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

module.exports = router;