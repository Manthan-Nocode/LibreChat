const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const {
  UniversityBudget,
  UniversityUsage
} = require('../../models/university');
const ExcelJS = require('exceljs');

const router = express.Router();

// Apply authentication middleware to all budget routes
router.use(requireJwtAuth);
router.use(checkAdminOrHigher);


// ============================================
// BUDGET MANAGEMENT
// ============================================

// GET /api/university/budget - List all budgets
router.get('/', async (req, res) => {
  try {
    const { 
      department, 
      budgetPeriod, 
      status, 
      year,
      page = 1, 
      limit = 20 
    } = req.query;
    
    // Build query
    const query = {};
    if (department) query.department = department;
    if (budgetPeriod) query.budgetPeriod = budgetPeriod;
    if (status) query.status = status;
    if (year) query['period.year'] = parseInt(year);
    
    const budgets = await UniversityBudget.find(query)
      .populate('createdBy', 'name email')
      .populate('lastModifiedBy', 'name email')
      .sort({ 'period.start': -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .lean()
      .catch(err => {
        console.warn('Budget query failed, returning empty array:', err.message);
        return [];
      });
    
    const totalBudgets = await UniversityBudget.countDocuments(query)
      .catch(err => {
        console.warn('Budget count failed, returning 0:', err.message);
        return 0;
      });
    
    // Calculate usage percentages with safety checks
    const budgetsWithUsage = (budgets || []).map(budget => ({
      ...budget,
      usagePercentage: budget.allocations?.total > 0 ? 
        ((budget.spent?.total || 0) / budget.allocations.total * 100) : 0,
      premiumUsagePercentage: budget.allocations?.premium > 0 ? 
        ((budget.spent?.premium || 0) / budget.allocations.premium * 100) : 0
    }));
    
    // Calculate totals for overview with safety checks
    const totalBudget = budgetsWithUsage.reduce((sum, b) => 
      sum + (b.allocations?.total || 0), 0);
    const totalSpend = budgetsWithUsage.reduce((sum, b) => 
      sum + (b.spent?.total || 0), 0);
    
    // Get real user counts per department
    const { User } = require('../../db/models');
    const userCounts = await User.aggregate([
      {
        $group: {
          _id: '$department',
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
    
    const previousMonthSpending = await UniversityUsage.aggregate([
      {
        $match: {
          requestTime: { $gte: previousMonthStart, $lte: previousMonthEnd }
        }
      },
      {
        $group: {
          _id: '$department',
          totalSpent: { $sum: '$cost.total' }
        }
      }
    ]);
    
    // Create lookup map for previous month spending
    const previousSpendingMap = previousMonthSpending.reduce((acc, item) => {
      acc[item._id] = item.totalSpent;
      return acc;
    }, {});
    
    // Transform to match frontend expectations with real data
    const transformedBudgets = budgetsWithUsage.map(budget => ({
      id: budget._id,
      department: budget.department,
      monthlyLimit: budget.allocations.total,
      currentSpend: budget.spent.total,
      lastMonthSpend: previousSpendingMap[budget.department] || 0, // Real previous month data
      dailyLimit: budget.allocations.total / 30,
      userCount: userCountMap[budget.department] || 0, // Real user count per department
      status: budget.spent.total > budget.allocations.total * 0.9 ? 'critical' : 
              budget.spent.total > budget.allocations.total * 0.7 ? 'warning' : 'healthy',
      alertThreshold: budget.alerts?.thresholds?.warning || 80,
      autoRenewal: budget.autoRenew || false
    }));
    
    res.json({
      success: true,
      data: {
        totalBudget,
        totalSpend,
        remainingBudget: totalBudget - totalSpend,
        budgets: transformedBudgets,
        globalSettings: {
          defaultMonthlyLimit: 1000,
          defaultDailyLimit: 100,
          alertThreshold: 80,
          autoRenewal: true
        },
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(totalBudgets / limit),
          totalBudgets,
          budgetsPerPage: parseInt(limit)
        }
      }
    });
  } catch (error) {
    console.error('Budget list error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch budgets',
      error: error.message
    });
  }
});

// GET /api/university/budget/export - Export budget data (must be before /:budgetId route)
router.get('/export', async (req, res) => {
  try {
    const { format = 'xlsx' } = req.query;

    // Get budgets with error handling for empty collections
    let budgets = [];
    try {
      budgets = await UniversityBudget.find()
        .populate('createdBy', 'name email')
        .lean();
    } catch (dbError) {
      console.log('Database query error, returning empty budget data:', dbError.message);
      // Return empty dataset if database query fails
      budgets = [];
    }

    if (format === 'xlsx' || format === 'excel') {
      // Create Excel workbook
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Budget Data');

      // Define columns with proper formatting
      worksheet.columns = [
        { header: 'Department', key: 'department', width: 20 },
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
            department: budget.department || 'Unknown',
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
            department: 'Error',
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
        department: 'TOTAL',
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
      res.setHeader('Content-Disposition', `attachment; filename="university-budget-export-${new Date().toISOString().split('T')[0]}.xlsx"`);
      res.send(excelBuffer);
    } else {
      // Create CSV content
      const csvHeader = 'Department,Budget Period,Period Start,Period End,Total Allocated,Premium Allocated,Cost Optimized Allocated,Total Spent,Premium Spent,Cost Optimized Spent,Total Remaining,Premium Remaining,Cost Optimized Remaining,Usage %,Status,Auto Renew,Created Date,Created By\n';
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

        return `"${budget.department || 'Unknown'}","${budget.budgetPeriod || 'monthly'}","${budget.period?.start ? new Date(budget.period.start).toLocaleDateString() : 'N/A'}","${budget.period?.end ? new Date(budget.period.end).toLocaleDateString() : 'N/A'}","${totalAllocated}","${premiumAllocated}","${costOptimizedAllocated}","${totalSpent}","${premiumSpent}","${costOptimizedSpent}","${totalRemaining}","${premiumRemaining}","${costOptimizedRemaining}","${usagePercent}%","${budget.status || 'active'}","${budget.autoRenew ? 'Yes' : 'No'}","${budget.createdAt ? new Date(budget.createdAt).toLocaleDateString() : 'N/A'}","${budget.createdBy?.name || budget.createdBy?.email || 'System'}"`;
      }).join('\n');

      const csvContent = csvHeader + csvRows;

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="university-budget-export-${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    }
  } catch (error) {
    console.error('Export budget error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export budget data',
      error: error.message
    });
  }
});

// GET /api/university/budget/:budgetId - Get specific budget details
router.get('/:budgetId', async (req, res) => {
  try {
    const { budgetId } = req.params;
    
    const budget = await UniversityBudget.findById(budgetId)
      .populate('createdBy', 'name email')
      .populate('lastModifiedBy', 'name email')
      .lean();
    
    if (!budget) {
      return res.status(404).json({
        success: false,
        message: 'Budget not found'
      });
    }
    
    // Get spending breakdown by model
    const spendingBreakdown = await UniversityUsage.aggregate([
      {
        $match: {
          department: budget.department,
          requestTime: { 
            $gte: budget.period.start, 
            $lte: budget.period.end 
          }
        }
      },
      {
        $group: {
          _id: '$model',
          totalCost: { $sum: '$cost.total' },
          requestCount: { $sum: 1 },
          totalTokens: { $sum: '$tokensUsed.total' }
        }
      },
      { $sort: { totalCost: -1 } }
    ]);
    
    // Get daily spending trend
    const dailyTrend = await UniversityUsage.aggregate([
      {
        $match: {
          department: budget.department,
          requestTime: { 
            $gte: budget.period.start, 
            $lte: budget.period.end 
          }
        }
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$requestTime' } },
          totalCost: { $sum: '$cost.total' },
          requestCount: { $sum: 1 }
        }
      },
      { $sort: { '_id': 1 } }
    ]);
    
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
  } catch (error) {
    console.error('Budget details error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch budget details',
      error: error.message
    });
  }
});

// POST /api/university/budget - Create new budget
router.post('/', async (req, res) => {
  try {
    const {
      department,
      budgetPeriod,
      period,
      allocations,
      limits,
      alerts
    } = req.body;
    
    // Validate required fields
    if (!department || !budgetPeriod || !period || !allocations) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: department, budgetPeriod, period, allocations'
      });
    }
    
    // Check if budget already exists for this period
    const existingBudget = await UniversityBudget.findOne({
      department,
      'period.start': period.start,
      'period.end': period.end
    });
    
    if (existingBudget) {
      return res.status(409).json({
        success: false,
        message: 'Budget already exists for this department and period'
      });
    }
    
    const budget = new UniversityBudget({
      department,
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
    
    res.status(201).json({
      success: true,
      message: 'Budget created successfully',
      data: budget
    });
  } catch (error) {
    console.error('Create budget error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create budget',
      error: error.message
    });
  }
});

// PUT /api/university/budget/:budgetId - Update budget
router.put('/:budgetId', async (req, res) => {
  try {
    const { budgetId } = req.params;
    const {
      allocations,
      limits,
      alerts,
      status
    } = req.body;
    
    const budget = await UniversityBudget.findById(budgetId);
    
    if (!budget) {
      return res.status(404).json({
        success: false,
        message: 'Budget not found'
      });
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
    
    res.json({
      success: true,
      message: 'Budget updated successfully',
      data: budget
    });
  } catch (error) {
    console.error('Update budget error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update budget',
      error: error.message
    });
  }
});

// DELETE /api/university/budget/:budgetId - Delete budget
router.delete('/:budgetId', async (req, res) => {
  try {
    const { budgetId } = req.params;
    
    const budget = await UniversityBudget.findById(budgetId);
    
    if (!budget) {
      return res.status(404).json({
        success: false,
        message: 'Budget not found'
      });
    }
    
    // Check if budget has any spending
    if (budget.spent.total > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete budget with recorded spending. Consider marking as inactive instead.'
      });
    }
    
    await UniversityBudget.findByIdAndDelete(budgetId);
    
    res.json({
      success: true,
      message: 'Budget deleted successfully'
    });
  } catch (error) {
    console.error('Delete budget error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete budget',
      error: error.message
    });
  }
});

// ============================================
// BUDGET OPERATIONS
// ============================================

// POST /api/university/budget/bulk-create - Create budgets for multiple departments
router.post('/bulk-create', async (req, res) => {
  try {
    const {
      departments,
      budgetPeriod,
      period,
      defaultAllocations
    } = req.body;
    
    if (!departments || !Array.isArray(departments) || departments.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Departments array is required'
      });
    }
    
    const budgets = departments.map(dept => ({
      department: dept.name,
      budgetPeriod,
      period: {
        start: new Date(period.start),
        end: new Date(period.end),
        month: period.month,
        year: period.year,
        semester: period.semester
      },
      allocations: dept.allocations || defaultAllocations,
      createdBy: req.user.id
    }));
    
    const createdBudgets = await UniversityBudget.insertMany(budgets);
    
    res.status(201).json({
      success: true,
      message: `Created ${createdBudgets.length} budgets successfully`,
      data: createdBudgets
    });
  } catch (error) {
    console.error('Bulk create budgets error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create budgets',
      error: error.message
    });
  }
});

// PUT /api/university/budget/:budgetId/freeze - Freeze budget
router.put('/:budgetId/freeze', async (req, res) => {
  try {
    const { budgetId } = req.params;
    const { reason } = req.body;
    
    const budget = await UniversityBudget.findById(budgetId);
    
    if (!budget) {
      return res.status(404).json({
        success: false,
        message: 'Budget not found'
      });
    }
    
    budget.status = 'frozen';
    budget.approval.notes = reason || 'Budget frozen by admin';
    budget.lastModifiedBy = req.user.id;
    
    await budget.save();
    
    res.json({
      success: true,
      message: 'Budget frozen successfully',
      data: budget
    });
  } catch (error) {
    console.error('Freeze budget error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to freeze budget',
      error: error.message
    });
  }
});

// PUT /api/university/budget/:budgetId/unfreeze - Unfreeze budget
router.put('/:budgetId/unfreeze', async (req, res) => {
  try {
    const { budgetId } = req.params;
    
    const budget = await UniversityBudget.findById(budgetId);
    
    if (!budget) {
      return res.status(404).json({
        success: false,
        message: 'Budget not found'
      });
    }
    
    budget.status = 'active';
    budget.lastModifiedBy = req.user.id;
    
    await budget.save();
    
    res.json({
      success: true,
      message: 'Budget unfrozen successfully',
      data: budget
    });
  } catch (error) {
    console.error('Unfreeze budget error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to unfreeze budget',
      error: error.message
    });
  }
});

// ============================================
// BUDGET ANALYTICS
// ============================================

// GET /api/university/budget/analytics/overview - Budget overview analytics
router.get('/analytics/overview', async (req, res) => {
  try {
    const { year, month } = req.query;
    const currentYear = year ? parseInt(year) : new Date().getFullYear();
    const currentMonth = month ? parseInt(month) : new Date().getMonth() + 1;
    
    const [
      budgetSummary,
      departmentComparison,
      monthlyTrend
    ] = await Promise.all([
      UniversityBudget.aggregate([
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
      UniversityBudget.find({
        'period.year': currentYear,
        'period.month': currentMonth
      }).select('department allocations spent status').lean(),
      UniversityBudget.aggregate([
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
        departmentComparison: departmentComparison.map(budget => ({
          ...budget,
          usagePercentage: budget.allocations.total > 0 ? 
            (budget.spent.total / budget.allocations.total * 100) : 0
        })),
        monthlyTrend
      }
    });
  } catch (error) {
    console.error('Budget analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch budget analytics',
      error: error.message
    });
  }
});

module.exports = router;