const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const { 
  UniversityBudget,
  UniversityUsage
} = require('../../models/university');

const router = express.Router();

// Apply authentication and admin check to all routes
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
      .lean();
    
    const totalBudgets = await UniversityBudget.countDocuments(query);
    
    // Calculate usage percentages
    const budgetsWithUsage = budgets.map(budget => ({
      ...budget,
      usagePercentage: budget.allocations.total > 0 ? 
        (budget.spent.total / budget.allocations.total * 100) : 0,
      premiumUsagePercentage: budget.allocations.premium > 0 ? 
        (budget.spent.premium / budget.allocations.premium * 100) : 0
    }));
    
    // Calculate totals for overview
    const totalBudget = budgetsWithUsage.reduce((sum, b) => sum + b.allocations.total, 0);
    const totalSpend = budgetsWithUsage.reduce((sum, b) => sum + b.spent.total, 0);
    
    // Transform to match frontend expectations
    const transformedBudgets = budgetsWithUsage.map(budget => ({
      id: budget._id,
      department: budget.department,
      monthlyLimit: budget.allocations.total,
      currentSpend: budget.spent.total,
      lastMonthSpend: budget.spent.total * 0.8, // Mock previous month data
      dailyLimit: budget.allocations.total / 30,
      userCount: 5, // Mock user count per department
      status: budget.spent.total > budget.allocations.total * 0.9 ? 'critical' : 
              budget.spent.total > budget.allocations.total * 0.7 ? 'warning' : 'healthy',
      alertThreshold: 80,
      autoRenewal: true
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

// PUT /api/university/budget/:budgetId - Update budget with real-time sync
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

    // Store original values for comparison
    const originalAllocations = { ...budget.allocations };
    const originalLimits = { ...budget.limits };
    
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

    // Real-time synchronization - notify all affected users instantly
    const realTimeSyncManager = req.app.locals.webSocket?.realTimeSyncManager;
    if (realTimeSyncManager) {
      // Determine if this affects individual users or department
      const affectedDepartment = budget.department;
      
      // Send real-time budget update
      realTimeSyncManager.handleBudgetUpdate({
        departmentId: affectedDepartment,
        newBudget: {
          available: budget.allocations.premium || 0,
          used: budget.spending.premium || 0,
          limit: budget.limits.monthly || 0,
          status: budget.status
        },
        budgetType: 'department',
        adminId: req.user.id,
        changes: {
          allocations: allocations || {},
          limits: limits || {},
          alerts: alerts || {},
          status
        }
      });

      // Log compliance activity for budget changes
      realTimeSyncManager.logComplianceActivity('budget-update', req.user.id, {
        budgetId,
        department: affectedDepartment,
        changes: {
          allocations: { original: originalAllocations, updated: budget.allocations },
          limits: { original: originalLimits, updated: budget.limits }
        },
        timestamp: Date.now()
      });
    }
    
    res.json({
      success: true,
      message: 'Budget updated successfully with real-time sync',
      data: budget,
      realTimeSync: {
        notificationsSent: !!realTimeSyncManager,
        affectedDepartment: budget.department,
        timestamp: Date.now()
      }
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

// GET /api/university/budget/export - Export budget data as CSV
router.get('/export', async (req, res) => {
  try {
    const budgets = await UniversityBudget.find()
      .populate('createdBy', 'name email')
      .lean();
    
    // Create CSV content
    const csvHeader = 'Department,Budget Period,Total Allocated,Total Spent,Remaining,Usage %,Status,Created Date\n';
    const csvRows = budgets.map(budget => {
      const usagePercent = budget.allocations.total > 0 ? 
        ((budget.spent.total / budget.allocations.total) * 100).toFixed(2) : '0.00';
      return `"${budget.department}","${budget.budgetPeriod}","${budget.allocations.total}","${budget.spent.total}","${budget.remaining.total}","${usagePercent}%","${budget.status}","${budget.createdAt}"`;
    }).join('\n');
    
    const csvContent = csvHeader + csvRows;
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=budget-export.csv');
    res.send(csvContent);
  } catch (error) {
    console.error('Export budget error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export budget data'
    });
  }
});

module.exports = router;