const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const {
  CompanyBudget,
  CompanyUsage
} = require('../../models/company');
const ExcelJS = require('exceljs');
const asyncHandler = require('../../middleware/asyncHandler');
const { ValidationError, DatabaseError, NotFoundError } = require('../../utils/errors');
const logger = require('~/config/winston');

// Import refactored analytics services
const {
  getCostBreakdown,
  getTimeSeriesData,
  getCurrentPeriodSummary
} = require('../../services/analyticsAggregations');

const router = express.Router();

// Apply authentication middleware to all budget routes
router.use(requireJwtAuth);
router.use(checkAdminOrHigher);

// ============================================
// VALIDATION HELPERS
// ============================================

/**
 * Validate budget period
 * @param {string} budgetPeriod - Budget period type
 * @throws {ValidationError} If period is invalid
 */
const validateBudgetPeriod = (budgetPeriod) => {
  const validPeriods = ['monthly', 'quarterly', 'annual', 'semester'];
  if (budgetPeriod && !validPeriods.includes(budgetPeriod)) {
    throw new ValidationError(
      `Invalid budget period. Must be one of: ${validPeriods.join(', ')}. Received: ${budgetPeriod}`
    );
  }
};

/**
 * Validate budget status
 * @param {string} status - Budget status
 * @throws {ValidationError} If status is invalid
 */
const validateBudgetStatus = (status) => {
  const validStatuses = ['active', 'frozen', 'exceeded', 'inactive'];
  if (status && !validStatuses.includes(status)) {
    throw new ValidationError(
      `Invalid budget status. Must be one of: ${validStatuses.join(', ')}. Received: ${status}`
    );
  }
};

/**
 * Validate date range
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 * @throws {ValidationError} If date range is invalid
 */
const validateDateRange = (startDate, endDate) => {
  if (startDate && endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    if (isNaN(start.getTime())) {
      throw new ValidationError('Invalid start date format');
    }
    if (isNaN(end.getTime())) {
      throw new ValidationError('Invalid end date format');
    }
    if (start > end) {
      throw new ValidationError('Start date must be before end date');
    }
  }
};

/**
 * Validate allocations
 * @param {Object} allocations - Budget allocations
 * @throws {ValidationError} If allocations are invalid
 */
const validateAllocations = (allocations) => {
  if (!allocations || typeof allocations !== 'object') {
    throw new ValidationError('Allocations must be an object');
  }
  
  if (!allocations.total || allocations.total <= 0) {
    throw new ValidationError('Total allocation must be greater than 0');
  }
  
  // Validate sub-allocations don't exceed total
  const subTotal = (allocations.premium || 0) + 
                   (allocations.costOptimized || 0) + 
                   (allocations.groq || 0);
  
  if (subTotal > allocations.total) {
    throw new ValidationError('Sum of sub-allocations cannot exceed total allocation');
  }
};

/**
 * Validate pagination parameters
 * @param {number} page - Page number
 * @param {number} limit - Items per page
 * @throws {ValidationError} If pagination params are invalid
 */
const validatePagination = (page, limit) => {
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);
  
  if (pageNum < 1) {
    throw new ValidationError('Page number must be at least 1');
  }
  
  if (limitNum < 1 || limitNum > 100) {
    throw new ValidationError('Limit must be between 1 and 100');
  }
};


// ============================================
// BUDGET MANAGEMENT
// ============================================

// GET /api/company/budgets - List all budgets
router.get('/', asyncHandler(async (req, res) => {
  logger.info('Budget GET request received', { query: req.query, user: req.user?.id });
  
  const { 
    businessUnit, 
    budgetPeriod, 
    status, 
    year,
    page = 1, 
    limit = 20 
  } = req.query;
  
  // Validate inputs
  validatePagination(page, limit);
  validateBudgetPeriod(budgetPeriod);
  validateBudgetStatus(status);
  
  if (year && (isNaN(year) || parseInt(year) < 2000 || parseInt(year) > 2100)) {
    throw new ValidationError('Year must be between 2000 and 2100');
  }
  
  // Build query
  const query = {};
  if (businessUnit) query.businessUnit = businessUnit;
  if (budgetPeriod) query.budgetPeriod = budgetPeriod;
  if (status) query.status = status;
  if (year) query['period.year'] = parseInt(year);
  
  logger.info('Fetching budgets', { query, page, limit });
  
  // Execute queries in parallel
  const [budgets, totalBudgets] = await Promise.all([
    CompanyBudget.find(query)
      .populate('createdBy', 'name email')
      .populate('lastModifiedBy', 'name email')
      .sort({ 'period.start': -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit))
      .lean(),
    CompanyBudget.countDocuments(query)
  ]);
  
  // Calculate usage percentages
  const budgetsWithUsage = budgets.map(budget => ({
    ...budget,
    usagePercentage: budget.allocations?.total > 0 ? 
      ((budget.spent?.total || 0) / budget.allocations.total * 100) : 0,
    premiumUsagePercentage: budget.allocations?.premium > 0 ? 
      ((budget.spent?.premium || 0) / budget.allocations.premium * 100) : 0
  }));
  
  // Calculate totals for overview
  const totalBudget = budgetsWithUsage.reduce((sum, b) => 
    sum + (b.allocations?.total || 0), 0);
  const totalSpend = budgetsWithUsage.reduce((sum, b) => 
    sum + (b.spent?.total || 0), 0);
  
  // Get real user counts per business unit
  const { User } = require('../../db/models');
  const userCounts = await User.aggregate([
    {
      $group: {
        _id: { $ifNull: ['$businessUnit', 'Unassigned'] },
        count: { $sum: 1 }
      }
    }
  ]);
  
  // Create lookup map for user counts
  const userCountMap = userCounts.reduce((acc, item) => {
    acc[item._id] = item.count;
    return acc;
  }, {});
  
  // Get previous month spending for comparison
  const previousMonthStart = new Date();
  previousMonthStart.setMonth(previousMonthStart.getMonth() - 1);
  previousMonthStart.setDate(1);
  previousMonthStart.setHours(0, 0, 0, 0);
  
  const previousMonthEnd = new Date(previousMonthStart);
  previousMonthEnd.setMonth(previousMonthEnd.getMonth() + 1);
  previousMonthEnd.setDate(0);
  previousMonthEnd.setHours(23, 59, 59, 999);
  
  // REFACTORED: Using getCostBreakdown() service for previous month spending
  const previousMonthSpending = await getCostBreakdown(
    previousMonthStart,
    'businessUnit',
    { requestTime: { $lte: previousMonthEnd } }
  ).then(results =>
    results.map(item => ({
      _id: item._id || 'Unassigned',
      totalSpent: item.totalCost || 0
    }))
  );
  
  // Create lookup map for previous month spending
  const previousSpendingMap = previousMonthSpending.reduce((acc, item) => {
    acc[item._id] = item.totalSpent;
    return acc;
  }, {});
  
  // Transform to match frontend expectations with real data
  const transformedBudgets = budgetsWithUsage.map(budget => ({
    id: budget._id,
    businessUnit: budget.businessUnit,
    monthlyLimit: budget.allocations.total,
    currentSpend: budget.spent.total,
    lastMonthSpend: previousSpendingMap[budget.businessUnit] || 0,
    dailyLimit: budget.allocations.total / 30,
    userCount: userCountMap[budget.businessUnit] || 0,
    status: budget.spent.total > budget.allocations.total * 0.9 ? 'critical' : 
            budget.spent.total > budget.allocations.total * 0.7 ? 'warning' : 'healthy',
    alertThreshold: budget.alerts?.thresholds?.warning || 80,
    autoRenewal: budget.autoRenew || false
  }));
  
  // Get total user count for pricing calculator
  const totalUserCount = await User.countDocuments();
  
  logger.info('Budget list fetched successfully', { 
    count: budgets.length, 
    totalBudgets,
    page 
  });

  // Transform budgets to businessUnits format for subscription component compatibility
  // If no budgets exist, create businessUnits from actual user distribution
  let businessUnits;
  if (transformedBudgets.length > 0) {
    businessUnits = transformedBudgets.map(budget => ({
      id: budget.id,
      name: budget.businessUnit || 'Unassigned',
      userCount: budget.userCount || 0
    }));
  } else {
    // No budgets exist, create businessUnits from user counts
    businessUnits = userCounts.map((userGroup, index) => ({
      id: `bu_${index + 1}`,
      name: userGroup._id || 'Unassigned',
      userCount: userGroup.count
    }));
  }
  
  res.json({
    success: true,
    data: {
      totalBudget,
      totalSpend,
      remainingBudget: totalBudget - totalSpend,
      budgets: transformedBudgets,
      businessUnits: businessUnits, // Add this for subscription component
      totalUsers: totalUserCount,
      currentPlan: 'pro',
      billingPeriod: 'monthly',
      monthlyCost: totalBudget,
      annualSavings: totalBudget * 12 * 0.15,
      globalSettings: {
        defaultMonthlyLimit: 1000,
        defaultDailyLimit: 100,
        alertThreshold: 80,
        autoRenewal: true
      },
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalBudgets / parseInt(limit)),
        totalBudgets,
        budgetsPerPage: parseInt(limit)
      }
    }
  });
}));

// GET /api/Enterprise/budget/export - Export budget data (must be before /:budgetId route)
router.get('/export', asyncHandler(async (req, res) => {
  const { format = 'xlsx' } = req.query;

  // Validate format
  const validFormats = ['xlsx', 'excel', 'csv'];
  if (!validFormats.includes(format.toLowerCase())) {
    throw new ValidationError(`Invalid format. Must be one of: ${validFormats.join(', ')}`);
  }

  logger.info('Exporting budget data', { format });

  // Get budgets
  const budgets = await CompanyBudget.find()
    .populate('createdBy', 'name email')
    .lean();

  if (format === 'xlsx' || format === 'excel') {
      // Create Excel workbook
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Budget Data');

      // Define columns with proper formatting
      worksheet.columns = [
        { header: 'Business Unit', key: 'businessUnit', width: 20 },
        { header: 'Budget Period', key: 'budgetPeriod', width: 15 },
        { header: 'Period Start', key: 'periodStart', width: 15 },
        { header: 'Period End', key: 'periodEnd', width: 15 },
        { header: 'Total Allocated ($)', key: 'totalAllocated', width: 18 },
        { header: 'Premium Allocated ($)', key: 'premiumAllocated', width: 18 },
        { header: 'Cost Optimized Allocated ($)', key: 'costOptimizedAllocated', width: 22 },
        { header: 'Total Spent ($)', key: 'totalSpent', width: 15 },
        { header: 'Premium Spent ($)', key: 'premiumSpent', width: 15 },
        { header: 'Cost Optimized Spent ($)', key: 'costOptimizedSpent', width: 20 },
        { header: 'Total Remaining ($)', key: 'totalRemaining', width: 18 },
        { header: 'Premium Remaining ($)', key: 'premiumRemaining', width: 18 },
        { header: 'Cost Optimized Remaining ($)', key: 'costOptimizedRemaining', width: 25 },
        { header: 'Usage %', key: 'usagePercent', width: 10 },
        { header: 'Status', key: 'status', width: 12 },
        { header: 'Auto Renew', key: 'autoRenew', width: 12 },
        { header: 'Created Date', key: 'createdDate', width: 15 },
        { header: 'Created By', key: 'createdBy', width: 20 }
      ];

      // Add data rows with comprehensive information
      const budgetData = budgets.map(budget => {
        try {
          const totalAllocated = budget.allocations?.total || 0;
          const premiumAllocated = budget.allocations?.premium || 0;
          const costOptimizedAllocated = budget.allocations?.costOptimized || 0;
          const totalSpent = budget.spent?.total || 0;
          const premiumSpent = budget.spent?.premium || 0;
          const costOptimizedSpent = budget.spent?.costOptimized || 0;
          const totalRemaining = budget.remaining?.total || 0;
          const premiumRemaining = budget.remaining?.premium || 0;
          const costOptimizedRemaining = budget.remaining?.costOptimized || 0;
          const usagePercent = totalAllocated > 0 ?
            ((totalSpent / totalAllocated) * 100).toFixed(2) : '0.00';

          return {
            businessUnit: budget.businessUnit || 'Unknown',
            budgetPeriod: budget.budgetPeriod || 'monthly',
            periodStart: budget.period?.start ? new Date(budget.period.start).toLocaleDateString() : 'N/A',
            periodEnd: budget.period?.end ? new Date(budget.period.end).toLocaleDateString() : 'N/A',
            totalAllocated: totalAllocated,
            premiumAllocated: premiumAllocated,
            costOptimizedAllocated: costOptimizedAllocated,
            totalSpent: totalSpent,
            premiumSpent: premiumSpent,
            costOptimizedSpent: costOptimizedSpent,
            totalRemaining: totalRemaining,
            premiumRemaining: premiumRemaining,
            costOptimizedRemaining: costOptimizedRemaining,
            usagePercent: usagePercent + '%',
            status: budget.status || 'active',
            autoRenew: budget.autoRenew ? 'Yes' : 'No',
            createdDate: budget.createdAt ? new Date(budget.createdAt).toLocaleDateString() : 'N/A',
            createdBy: budget.createdBy?.name || budget.createdBy?.email || 'System'
          };
        } catch (rowError) {
          console.error('Error processing budget row:', rowError);
          return {
            businessUnit: 'Error',
            budgetPeriod: 'Error',
            periodStart: 'N/A',
            periodEnd: 'N/A',
            totalAllocated: 0,
            premiumAllocated: 0,
            costOptimizedAllocated: 0,
            totalSpent: 0,
            premiumSpent: 0,
            costOptimizedSpent: 0,
            totalRemaining: 0,
            premiumRemaining: 0,
            costOptimizedRemaining: 0,
            usagePercent: '0%',
            status: 'error',
            autoRenew: 'No',
            createdDate: 'N/A',
            createdBy: 'System'
          };
        }
      });

      worksheet.addRows(budgetData);

      // Style the header row with blue background and borders
      const headerRow = worksheet.getRow(1);
      headerRow.eachCell((cell, colNumber) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: '4472C4' } // Blue color
        };
        cell.font = {
          color: { argb: 'FFFFFF' }, // White text
          bold: true,
          size: 12
        };
        cell.border = {
          top: { style: 'medium', color: { argb: '2F528F' } },
          left: { style: 'medium', color: { argb: '2F528F' } },
          bottom: { style: 'medium', color: { argb: '2F528F' } },
          right: { style: 'medium', color: { argb: '2F528F' } }
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });

      // Set header row height
      headerRow.height = 25;

      // Format numeric columns as currency
      const currencyColumns = [5, 6, 7, 8, 9, 10, 11, 12]; // Column indices for currency fields
      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber > 1) { // Skip header row
          currencyColumns.forEach(colIndex => {
            const cell = row.getCell(colIndex);
            if (cell.value && !isNaN(cell.value)) {
              cell.numFmt = '$#,##0.00';
            }
          });
        }
      });

      // Add borders to all cells
      worksheet.eachRow((row, rowNumber) => {
        row.eachCell((cell, colNumber) => {
          if (rowNumber > 1) { // Skip header row
            cell.border = {
              top: { style: 'thin', color: { argb: 'D9D9D9' } },
              left: { style: 'thin', color: { argb: 'D9D9D9' } },
              bottom: { style: 'thin', color: { argb: 'D9D9D9' } },
              right: { style: 'thin', color: { argb: 'D9D9D9' } }
            };
          }
        });
      });

      // Add summary row at the bottom
      const summaryRow = worksheet.addRow({
        businessUnit: 'TOTAL',
        totalAllocated: budgetData.reduce((sum, item) => sum + (item.totalAllocated || 0), 0),
        premiumAllocated: budgetData.reduce((sum, item) => sum + (item.premiumAllocated || 0), 0),
        costOptimizedAllocated: budgetData.reduce((sum, item) => sum + (item.costOptimizedAllocated || 0), 0),
        totalSpent: budgetData.reduce((sum, item) => sum + (item.totalSpent || 0), 0),
        premiumSpent: budgetData.reduce((sum, item) => sum + (item.premiumSpent || 0), 0),
        costOptimizedSpent: budgetData.reduce((sum, item) => sum + (item.costOptimizedSpent || 0), 0),
        totalRemaining: budgetData.reduce((sum, item) => sum + (item.totalRemaining || 0), 0),
        premiumRemaining: budgetData.reduce((sum, item) => sum + (item.premiumRemaining || 0), 0),
        costOptimizedRemaining: budgetData.reduce((sum, item) => sum + (item.costOptimizedRemaining || 0), 0),
        usagePercent: '',
        status: '',
        autoRenew: '',
        createdDate: '',
        createdBy: ''
      });

      // Style summary row
      summaryRow.eachCell((cell, colNumber) => {
        cell.font = { bold: true, size: 12 };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'E2EFDA' } // Light green background
        };
        cell.border = {
          top: { style: 'medium', color: { argb: '70AD47' } },
          left: { style: 'medium', color: { argb: '70AD47' } },
          bottom: { style: 'medium', color: { argb: '70AD47' } },
          right: { style: 'medium', color: { argb: '70AD47' } }
        };
      });

      // Generate Excel buffer
      const excelBuffer = await workbook.xlsx.writeBuffer();
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="Company-budget-export-${new Date().toISOString().split('T')[0]}.xlsx"`);
      res.send(excelBuffer);
    } else {
      // Create CSV content
      const csvHeader = 'Business Unit,Budget Period,Period Start,Period End,Total Allocated,Premium Allocated,Cost Optimized Allocated,Total Spent,Premium Spent,Cost Optimized Spent,Total Remaining,Premium Remaining,Cost Optimized Remaining,Usage %,Status,Auto Renew,Created Date,Created By\n';
      const csvRows = budgets.map(budget => {
        const totalAllocated = budget.allocations?.total || 0;
        const premiumAllocated = budget.allocations?.premium || 0;
        const costOptimizedAllocated = budget.allocations?.costOptimized || 0;
        const totalSpent = budget.spent?.total || 0;
        const premiumSpent = budget.spent?.premium || 0;
        const costOptimizedSpent = budget.spent?.costOptimized || 0;
        const totalRemaining = budget.remaining?.total || 0;
        const premiumRemaining = budget.remaining?.premium || 0;
        const costOptimizedRemaining = budget.remaining?.costOptimized || 0;
        const usagePercent = totalAllocated > 0 ?
          ((totalSpent / totalAllocated) * 100).toFixed(2) : '0.00';

        return `"${budget.businessUnit || 'Unknown'}","${budget.budgetPeriod || 'monthly'}","${budget.period?.start ? new Date(budget.period.start).toLocaleDateString() : 'N/A'}","${budget.period?.end ? new Date(budget.period.end).toLocaleDateString() : 'N/A'}","${totalAllocated}","${premiumAllocated}","${costOptimizedAllocated}","${totalSpent}","${premiumSpent}","${costOptimizedSpent}","${totalRemaining}","${premiumRemaining}","${costOptimizedRemaining}","${usagePercent}%","${budget.status || 'active'}","${budget.autoRenew ? 'Yes' : 'No'}","${budget.createdAt ? new Date(budget.createdAt).toLocaleDateString() : 'N/A'}","${budget.createdBy?.name || budget.createdBy?.email || 'System'}"`;
      }).join('\n');

      const csvContent = csvHeader + csvRows;

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="Company-budget-export-${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    }
    
    logger.info('Budget export completed successfully', { format, count: budgets.length });
}));

// GET /api/Enterprise/budget/:budgetId - Get specific budget details
router.get('/:budgetId', asyncHandler(async (req, res) => {
  const { budgetId } = req.params;
  
  // Validate budgetId format
  if (!budgetId || !budgetId.match(/^[0-9a-fA-F]{24}$/)) {
    throw new ValidationError('Invalid budget ID format');
  }
  
  logger.info('Fetching budget details', { budgetId });
  
  const budget = await CompanyBudget.findById(budgetId)
    .populate('createdBy', 'name email')
    .populate('lastModifiedBy', 'name email')
    .lean();
  
  if (!budget) {
    throw new NotFoundError('Budget');
  }
  
  // REFACTORED: Get spending breakdown by model and daily trend using services
  const additionalFilters = {
    businessUnit: budget.businessUnit || 'Unassigned',
    requestTime: { $lte: budget.period.end }
  };

  const [spendingBreakdown, dailyTrend] = await Promise.all([
    getCostBreakdown(budget.period.start, 'model', additionalFilters),
    getTimeSeriesData(budget.period.start, '%Y-%m-%d', additionalFilters).then(data =>
      data.map(item => ({
        _id: item.date,
        totalCost: item.totalCost,
        requestCount: item.requestCount
      }))
    )
  ]);
  
  logger.info('Budget details fetched successfully', { budgetId, businessUnit: budget.businessUnit });
  
  res.json({
    success: true,
    data: {
      budget,
      spendingBreakdown,
      dailyTrend,
      usagePercentage: budget.allocations.total > 0 ? 
        (budget.spent.total / budget.allocations.total * 100) : 0
    }
  });
}));

// POST /api/Enterprise/budget - Create new budget
router.post('/', asyncHandler(async (req, res) => {
  const {
    businessUnit,
    budgetPeriod,
    period,
    allocations,
    limits,
    alerts
  } = req.body;
  
  // Validate required fields
  if (!businessUnit || !budgetPeriod || !period || !allocations) {
    throw new ValidationError('Missing required fields: businessUnit, budgetPeriod, period, allocations');
  }
  
  // Validate inputs
  validateBudgetPeriod(budgetPeriod);
  validateAllocations(allocations);
  validateDateRange(period.start, period.end);
  
  logger.info('Creating new budget', { businessUnit, budgetPeriod });
  
  // Check if budget already exists for this period
  const existingBudget = await CompanyBudget.findOne({
    businessUnit,
    'period.start': period.start,
    'period.end': period.end
  });
  
  if (existingBudget) {
    throw new ValidationError('Budget already exists for this business unit and period', 409);
  }
  
  const budget = new CompanyBudget({
    businessUnit: businessUnit || 'Unassigned',
    budgetPeriod,
    period: {
      start: new Date(period.start),
      end: new Date(period.end),
      month: period.month,
      year: period.year,
      semester: period.semester
    },
    allocations,
    limits: limits || {},
    alerts: alerts || {},
    createdBy: req.user.id
  });
  
  await budget.save();
  
  logger.info('Budget created successfully', { budgetId: budget._id, businessUnit });
  
  res.status(201).json({
    success: true,
    message: 'Budget created successfully',
    data: budget
  });
}));

// PUT /api/Enterprise/budget/:budgetId - Update budget
router.put('/:budgetId', asyncHandler(async (req, res) => {
  const { budgetId } = req.params;
  const {
    allocations,
    limits,
    alerts,
    status
  } = req.body;
  
  // Validate budgetId
  if (!budgetId || !budgetId.match(/^[0-9a-fA-F]{24}$/)) {
    throw new ValidationError('Invalid budget ID format');
  }
  
  // Validate inputs if provided
  if (allocations) {
    validateAllocations(allocations);
  }
  if (status) {
    validateBudgetStatus(status);
  }
  
  logger.info('Updating budget', { budgetId });
  
  const budget = await CompanyBudget.findById(budgetId);
  
  if (!budget) {
    throw new NotFoundError('Budget');
  }
  
  // Update fields
  if (allocations) {
    budget.allocations = { ...budget.allocations, ...allocations };
  }
  if (limits) {
    budget.limits = { ...budget.limits, ...limits };
  }
  if (alerts) {
    budget.alerts = { ...budget.alerts, ...alerts };
  }
  if (status) {
    budget.status = status;
  }
  
  budget.lastModifiedBy = req.user.id;
  
  await budget.save();
  
  logger.info('Budget updated successfully', { budgetId });
  
  res.json({
    success: true,
    message: 'Budget updated successfully',
    data: budget
  });
}));

// DELETE /api/Enterprise/budget/:budgetId - Delete budget
router.delete('/:budgetId', asyncHandler(async (req, res) => {
  const { budgetId } = req.params;
  
  // Validate budgetId
  if (!budgetId || !budgetId.match(/^[0-9a-fA-F]{24}$/)) {
    throw new ValidationError('Invalid budget ID format');
  }
  
  logger.info('Deleting budget', { budgetId });
  
  const budget = await CompanyBudget.findById(budgetId);
  
  if (!budget) {
    throw new NotFoundError('Budget');
  }
  
  // Check if budget has any spending
  if (budget.spent.total > 0) {
    throw new ValidationError(
      'Cannot delete budget with recorded spending. Consider marking as inactive instead.',
      400
    );
  }
  
  await CompanyBudget.findByIdAndDelete(budgetId);
  
  logger.info('Budget deleted successfully', { budgetId });
  
  res.json({
    success: true,
    message: 'Budget deleted successfully'
  });
}));

// ============================================
// BUDGET OPERATIONS
// ============================================

// POST /api/Enterprise/budget/bulk-create - Create budgets for multiple business units
router.post('/bulk-create', asyncHandler(async (req, res) => {
  const {
    businessUnits,
    budgetPeriod,
    period,
    defaultAllocations
  } = req.body;
  
  // Validate inputs
  if (!businessUnits || !Array.isArray(businessUnits) || businessUnits.length === 0) {
    throw new ValidationError('Business units array is required and must not be empty');
  }
  
  if (!budgetPeriod || !period || !defaultAllocations) {
    throw new ValidationError('Missing required fields: budgetPeriod, period, defaultAllocations');
  }
  
  validateBudgetPeriod(budgetPeriod);
  validateDateRange(period.start, period.end);
  validateAllocations(defaultAllocations);
  
  logger.info('Bulk creating budgets', { businessUnitCount: businessUnits.length, budgetPeriod });
  
  const budgets = businessUnits.map(unit => ({
    businessUnit: unit.name,
    budgetPeriod,
    period: {
      start: new Date(period.start),
      end: new Date(period.end),
      month: period.month,
      year: period.year,
      semester: period.semester
    },
    allocations: unit.allocations || defaultAllocations,
    createdBy: req.user.id
  }));
  
  const createdBudgets = await CompanyBudget.insertMany(budgets);
  
  logger.info('Budgets created successfully', { count: createdBudgets.length });
  
  res.status(201).json({
    success: true,
    message: `Created ${createdBudgets.length} budgets successfully`,
    data: createdBudgets
  });
}));

// PUT /api/Enterprise/budget/:budgetId/freeze - Freeze budget
router.put('/:budgetId/freeze', asyncHandler(async (req, res) => {
  const { budgetId } = req.params;
  const { reason } = req.body;
  
  // Validate budgetId
  if (!budgetId || !budgetId.match(/^[0-9a-fA-F]{24}$/)) {
    throw new ValidationError('Invalid budget ID format');
  }
  
  logger.info('Freezing budget', { budgetId });
  
  const budget = await CompanyBudget.findById(budgetId);
  
  if (!budget) {
    throw new NotFoundError('Budget');
  }
  
  budget.status = 'frozen';
  budget.approval.notes = reason || 'Budget frozen by admin';
  budget.lastModifiedBy = req.user.id;
  
  await budget.save();
  
  logger.info('Budget frozen successfully', { budgetId });
  
  res.json({
    success: true,
    message: 'Budget frozen successfully',
    data: budget
  });
}));

// PUT /api/Enterprise/budget/:budgetId/unfreeze - Unfreeze budget
router.put('/:budgetId/unfreeze', asyncHandler(async (req, res) => {
  const { budgetId } = req.params;
  
  // Validate budgetId
  if (!budgetId || !budgetId.match(/^[0-9a-fA-F]{24}$/)) {
    throw new ValidationError('Invalid budget ID format');
  }
  
  logger.info('Unfreezing budget', { budgetId });
  
  const budget = await CompanyBudget.findById(budgetId);
  
  if (!budget) {
    throw new NotFoundError('Budget');
  }
  
  budget.status = 'active';
  budget.lastModifiedBy = req.user.id;
  
  await budget.save();
  
  logger.info('Budget unfrozen successfully', { budgetId });
  
  res.json({
    success: true,
    message: 'Budget unfrozen successfully',
    data: budget
  });
}));

// ============================================
// BUDGET ANALYTICS
// ============================================

// GET /api/Enterprise/budget/analytics/overview - Budget overview analytics
router.get('/analytics/overview', asyncHandler(async (req, res) => {
  const { year, month } = req.query;
  
  // Validate year and month
  const currentYear = year ? parseInt(year) : new Date().getFullYear();
  const currentMonth = month ? parseInt(month) : new Date().getMonth() + 1;
  
  if (year && (isNaN(currentYear) || currentYear < 2000 || currentYear > 2100)) {
    throw new ValidationError('Year must be between 2000 and 2100');
  }
  
  if (month && (isNaN(currentMonth) || currentMonth < 1 || currentMonth > 12)) {
    throw new ValidationError('Month must be between 1 and 12');
  }
  
  logger.info('Fetching budget analytics overview', { year: currentYear, month: currentMonth });
  
  const [
    budgetSummary,
    departmentComparison,
    monthlyTrend
  ] = await Promise.all([
    CompanyBudget.aggregate([
      {
        $match: {
          'period.year': currentYear,
          'period.month': currentMonth
        }
      },
      {
        $group: {
          _id: null,
          totalAllocated: { $sum: '$allocations.total' },
          totalSpent: { $sum: '$spent.total' },
          activeBudgets: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          frozenBudgets: { $sum: { $cond: [{ $eq: ['$status', 'frozen'] }, 1, 0] } },
          exceededBudgets: { $sum: { $cond: [{ $eq: ['$status', 'exceeded'] }, 1, 0] } }
        }
      }
    ]),
    CompanyBudget.find({
      'period.year': currentYear,
      'period.month': currentMonth
    }).select('businessUnit allocations spent status').lean(),
    CompanyBudget.aggregate([
      {
        $match: {
          'period.year': currentYear
        }
      },
      {
        $group: {
          _id: '$period.month',
          totalAllocated: { $sum: '$allocations.total' },
          totalSpent: { $sum: '$spent.total' }
        }
      },
      { $sort: { '_id': 1 } }
    ])
  ]);
  
  logger.info('Budget analytics fetched successfully', { 
    year: currentYear, 
    month: currentMonth,
    businessUnitCount: departmentComparison.length 
  });
  
  res.json({
    success: true,
    data: {
      summary: budgetSummary[0] || {
        totalAllocated: 0,
        totalSpent: 0,
        activeBudgets: 0,
        frozenBudgets: 0,
        exceededBudgets: 0
      },
      businessUnitComparison: departmentComparison.map(budget => ({
        ...budget,
        usagePercentage: budget.allocations.total > 0 ? 
          (budget.spent.total / budget.allocations.total * 100) : 0
      })),
      monthlyTrend
    }
  });
}));

module.exports = router;