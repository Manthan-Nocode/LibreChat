const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher, logRoleInfo } = require('../../server/middleware/roles/university');
const {
  UniversityUsage,
  UniversityQuota,
  UniversityBudget,
  UniversityAudit,
  UniversityViolation,
  UniversityPolicy,
  UniversitySettings,
  UniversityHelpers
} = require('../../models/university');
const { User } = require('../../db/models');
const ExcelJS = require('exceljs');

const router = express.Router();


// Apply authentication and university admin check to all routes
router.use(requireJwtAuth);
router.use(logRoleInfo);
router.use(checkAdminOrHigher);

// ============================================
// DASHBOARD OVERVIEW
// ============================================

// GET /api/university/admin/dashboard - Main dashboard metrics
router.get('/dashboard', async (req, res) => {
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
    
    // Get real-time metrics
    const [
      realTimeMetrics,
      totalUsers,
      activeUsers,
      departmentUsage,
      modelUsage,
      budgetSummary
    ] = await Promise.all([
      UniversityUsage.getRealTimeMetrics(),
      User.countDocuments(),
      User.countDocuments({ lastLoginIP: { $exists: true } }),
      UniversityUsage.getDepartmentUsage('all', startDate, new Date()),
      UniversityUsage.aggregate([
        {
          $match: {
            requestTime: { $gte: startDate }
          }
        },
        {
          $group: {
            _id: '$model',
            usage: { $sum: 1 },
            totalCost: { $sum: '$cost.total' },
            totalTokens: { $sum: '$tokensUsed.total' }
          }
        },
        { $sort: { usage: -1 } }
      ]),
      UniversityBudget.getBudgetSummary(startDate, new Date())
    ]);
    
    res.json({
      success: true,
      data: {
        timeframe,
        overview: {
          totalUsers,
          activeUsers,
          totalRequests: realTimeMetrics[0]?.totalRequests || 0,
          totalCost: realTimeMetrics[0]?.totalCost || 0,
          totalTokens: realTimeMetrics[0]?.totalTokens || 0,
          averageLatency: realTimeMetrics[0]?.averageLatency || 0,
          errorRate: realTimeMetrics[0]?.errorRate || 0,
          premiumUsagePercentage: realTimeMetrics[0]?.totalRequests ? 
            ((realTimeMetrics[0]?.premiumUsage || 0) / realTimeMetrics[0].totalRequests * 100) : 0
        },
        departmentUsage,
        modelUsage,
        budgetSummary
      }
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard data',
      error: error.message
    });
  }
});

// ============================================
// USER MANAGEMENT
// ============================================

// GET /api/university/admin/users - List all users with analytics
router.get('/users', async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 50, 
      department, 
      role, 
      search,
      sortBy = 'lastLogin',
      sortOrder = 'desc'
    } = req.query;
    
    // Build query
    const query = {};
    if (department) query.department = department;
    if (role) query.role = role;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { username: { $regex: search, $options: 'i' } }
      ];
    }
    
    // Get users with pagination
    const users = await User.find(query)
      .select('-password -refreshToken')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ [sortBy]: sortOrder === 'desc' ? -1 : 1 })
      .lean();
    
    const totalUsers = await User.countDocuments(query);
    
    // Get usage analytics for each user (last 30 days)
    const userIds = users.map(user => user._id);
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const usageStats = await UniversityUsage.aggregate([
      {
        $match: {
          userId: { $in: userIds },
          requestTime: { $gte: thirtyDaysAgo }
        }
      },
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
    
    // Get quota information
    const quotas = await UniversityQuota.find({ 
      userId: { $in: userIds } 
    }).lean();
    
    // Merge data with simplified structure for frontend
    const usersWithStats = users.map(user => {
      const usage = usageStats.find(u => u._id.toString() === user._id.toString()) || {
        totalCost: 0,
        totalTokens: 0,
        totalRequests: 0,
        lastActivity: null
      };
      
      const quota = quotas.find(q => q.userId.toString() === user._id.toString());
      
      // Set default quotas based on role
      const defaultQuotas = {
        monthlyBudget: user.role === 'admin' ? 500 : user.role === 'faculty' ? 100 : 25,
        dailyTokenLimit: user.role === 'admin' ? 100000 : user.role === 'faculty' ? 50000 : 10000,
        currentSpent: usage.totalCost,
        tokensUsed: usage.totalTokens
      };
      
      return {
        ...user,
        department: user.department || 'General',
        status: 'active', // Default status
        quota: quota ? {
          monthlyBudget: quota.monthlyQuotas?.premium?.allocated || defaultQuotas.monthlyBudget,
          dailyTokenLimit: quota.dailyLimits?.tokens?.allocated || defaultQuotas.dailyTokenLimit,
          currentSpent: usage.totalCost,
          tokensUsed: usage.totalTokens
        } : defaultQuotas,
        stats: {
          totalRequests: usage.totalRequests,
          totalCost: usage.totalCost,
          averageLatency: 250, // Default latency
          lastActive: usage.lastActivity || user.updatedAt
        }
      };
    });
    
    res.json({
      success: true,
      data: {
        users: usersWithStats,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(totalUsers / limit),
          totalUsers,
          usersPerPage: parseInt(limit)
        }
      }
    });
  } catch (error) {
    console.error('Users list error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch users',
      error: error.message
    });
  }
});

// GET /api/university/admin/users/:userId - Get detailed user info
router.get('/users/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { days = 30 } = req.query;
    
    const user = await User.findById(userId).select('-password -refreshToken');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    // Get user analytics
    const analytics = await UniversityHelpers.getUserAnalytics(userId, parseInt(days));
    
    // Get quota information
    const quota = await UniversityQuota.findOne({ userId });
    
    // Get recent usage
    const recentUsage = await UniversityUsage.find({ userId })
      .sort({ requestTime: -1 })
      .limit(50)
      .lean();
    
    // Format user data to match frontend expectations
    const userData = {
      ...user.toObject(),
      department: user.department || 'General',
      status: 'active',
      quota: quota ? {
        monthlyBudget: quota.monthlyQuotas?.premium?.allocated || (user.role === 'admin' ? 500 : user.role === 'faculty' ? 100 : 25),
        dailyTokenLimit: quota.dailyLimits?.tokens?.allocated || (user.role === 'admin' ? 100000 : user.role === 'faculty' ? 50000 : 10000),
        currentSpent: analytics?.totalCost || 0,
        tokensUsed: analytics?.totalTokens || 0
      } : {
        monthlyBudget: user.role === 'admin' ? 500 : user.role === 'faculty' ? 100 : 25,
        dailyTokenLimit: user.role === 'admin' ? 100000 : user.role === 'faculty' ? 50000 : 10000,
        currentSpent: analytics?.totalCost || 0,
        tokensUsed: analytics?.totalTokens || 0
      },
      stats: {
        totalRequests: analytics?.totalRequests || 0,
        totalCost: analytics?.totalCost || 0,
        averageLatency: analytics?.averageLatency || 250,
        lastActive: analytics?.lastActivity || user.updatedAt
      }
    };

    res.json({
      success: true,
      data: userData
    });
  } catch (error) {
    console.error('User detail error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user details',
      error: error.message
    });
  }
});

// PUT /api/university/admin/users/:userId - Update user basic info (role, department, status)
router.put('/users/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { role, department, status } = req.body;
    
    // Prepare update data
    const updateData = {};
    if (role !== undefined) updateData.role = role;
    if (department !== undefined) updateData.department = department;
    if (status !== undefined) updateData.isEnabled = status === 'active';
    
    // Update user
    const user = await User.findByIdAndUpdate(userId, updateData, { new: true })
      .select('-password -refreshToken');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    // Update or create quota for the user if needed
    let quota = await UniversityQuota.findOne({ userId });
    if (!quota && role) {
      quota = await UniversityHelpers.initializeUserQuota(
        userId,
        role,
        department || user.department || UniversityHelpers.getDepartmentFromEmail(user.email)
      );
    }
    
    res.json({
      success: true,
      message: 'User updated successfully',
      data: { user, quota }
    });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update user',
      error: error.message
    });
  }
});

// PUT /api/university/admin/users/:userId/quota - Update user quota
router.put('/users/:userId/quota', async (req, res) => {
  try {
    const { userId } = req.params;
    const { 
      monthlyBudget,
      dailyTokenLimit,
      premiumQuota, 
      tokenQuota, 
      dailyRequests, 
      dailyTokens,
      unlimitedAccess,
      notes 
    } = req.body;
    
    let quota = await UniversityQuota.findOne({ userId });
    
    if (!quota) {
      // Create new quota if doesn't exist
      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found'
        });
      }
      
      quota = await UniversityHelpers.initializeUserQuota(
        userId, 
        user.role, 
        user.department || UniversityHelpers.getDepartmentFromEmail(user.email)
      );
    }
    
    // Update quota values - handle both new simple structure and existing complex structure
    if (monthlyBudget !== undefined) {
      quota.monthlyQuotas.premium.allocated = monthlyBudget;
    }
    if (dailyTokenLimit !== undefined) {
      quota.dailyLimits.tokens.allocated = dailyTokenLimit;
    }
    if (premiumQuota !== undefined) {
      quota.monthlyQuotas.premium.allocated = premiumQuota;
    }
    if (tokenQuota !== undefined) {
      quota.monthlyQuotas.tokens.allocated = tokenQuota;
    }
    if (dailyRequests !== undefined) {
      quota.dailyLimits.requests.allocated = dailyRequests;
    }
    if (dailyTokens !== undefined) {
      quota.dailyLimits.tokens.allocated = dailyTokens;
    }
    if (unlimitedAccess !== undefined) {
      quota.overrides.unlimitedAccess = unlimitedAccess;
    }
    if (notes !== undefined) {
      quota.overrides.notes = notes;
    }
    
    await quota.save();
    
    res.json({
      success: true,
      message: 'User quota updated successfully',
      data: quota
    });
  } catch (error) {
    console.error('Update quota error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update user quota',
      error: error.message
    });
  }
});

// ============================================
// ANALYTICS & REPORTING
// ============================================

// GET /api/university/admin/analytics/usage - Usage analytics
router.get('/analytics/usage', async (req, res) => {
  try {
    const { 
      startDate, 
      endDate, 
      groupBy = 'day', 
      department, 
      model,
      userRole 
    } = req.query;
    
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();
    
    // Build match query
    const matchQuery = {
      requestTime: { $gte: start, $lte: end }
    };
    
    if (department) matchQuery.department = department;
    if (model) matchQuery.model = model;
    if (userRole) matchQuery.userRole = userRole;
    
    // Determine grouping format
    let dateFormat;
    switch (groupBy) {
      case 'hour':
        dateFormat = '%Y-%m-%d %H:00';
        break;
      case 'day':
        dateFormat = '%Y-%m-%d';
        break;
      case 'week':
        dateFormat = '%Y-%U';
        break;
      case 'month':
        dateFormat = '%Y-%m';
        break;
      default:
        dateFormat = '%Y-%m-%d';
    }
    
    const analytics = await UniversityUsage.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: dateFormat, date: '$requestTime' } },
            model: '$model',
            department: '$department',
            userRole: '$userRole'
          },
          totalCost: { $sum: '$cost.total' },
          totalTokens: { $sum: '$tokensUsed.total' },
          requestCount: { $sum: 1 },
          avgLatency: { $avg: '$latency' },
          errorCount: {
            $sum: {
              $cond: [{ $eq: ['$success', false] }, 1, 0]
            }
          }
        }
      },
      {
        $sort: { '_id.date': 1 }
      }
    ]);
    
    res.json({
      success: true,
      data: {
        analytics,
        filters: {
          startDate: start,
          endDate: end,
          groupBy,
          department,
          model,
          userRole
        }
      }
    });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch analytics',
      error: error.message
    });
  }
});

// GET /api/university/admin/analytics/costs - Cost analysis
router.get('/analytics/costs', async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));
    
    const [
      totalCosts,
      departmentCosts,
      modelCosts,
      dailyCosts
    ] = await Promise.all([
      UniversityUsage.aggregate([
        {
          $match: {
            requestTime: { $gte: startDate }
          }
        },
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
            }
          }
        }
      ]),
      UniversityUsage.aggregate([
        {
          $match: {
            requestTime: { $gte: startDate }
          }
        },
        {
          $group: {
            _id: '$department',
            totalCost: { $sum: '$cost.total' },
            requestCount: { $sum: 1 }
          }
        },
        { $sort: { totalCost: -1 } }
      ]),
      UniversityUsage.aggregate([
        {
          $match: {
            requestTime: { $gte: startDate }
          }
        },
        {
          $group: {
            _id: '$model',
            totalCost: { $sum: '$cost.total' },
            requestCount: { $sum: 1 },
            avgCostPerRequest: { $avg: '$cost.total' }
          }
        },
        { $sort: { totalCost: -1 } }
      ]),
      UniversityUsage.aggregate([
        {
          $match: {
            requestTime: { $gte: startDate }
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
      ])
    ]);
    
    res.json({
      success: true,
      data: {
        summary: totalCosts[0] || { totalCost: 0, premiumCost: 0, costOptimizedCost: 0 },
        departmentBreakdown: departmentCosts,
        modelBreakdown: modelCosts,
        dailyTrend: dailyCosts
      }
    });
  } catch (error) {
    console.error('Cost analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch cost analytics',
      error: error.message
    });
  }
});

// GET /api/university/admin/compliance - Real compliance and audit data
router.get('/compliance', async (req, res) => {
  try {
    const { limit = 50, offset = 0, search, startDate, endDate } = req.query;
    
    // Initialize default policies if none exist
    const policyCount = await UniversityPolicy.countDocuments();
    if (policyCount === 0) {
      console.log('No policies found, creating default compliance policies...');
      
      // Find or create a system user for policy ownership
      let systemUser = await User.findOne({ email: 'system@university.ai' });
      if (!systemUser) {
        systemUser = await User.create({
          email: 'system@university.ai',
          name: 'System',
          username: 'system',
          role: 'ADMIN'
        });
        console.log('Created system user for policy ownership');
      }
      
      // Create some basic default policies
      const defaultPolicy = new UniversityPolicy({
        name: 'Data Usage Policy',
        policyId: 'DUP-001',
        category: 'data_usage',
        status: 'active',
        description: 'Defines acceptable use of AI models and data processing within the university system',
        content: 'This policy outlines acceptable use of artificial intelligence models.',
        objectives: ['Ensure FERPA compliance', 'Protect university data'],
        scope: { appliesTo: ['all_users'], departments: [], excludedUsers: [] },
        rules: [{ 
          ruleId: 'DUP-001-R1',
          title: 'Data Protection',
          description: 'All data must be protected according to FERPA guidelines',
          mandatory: true,
          severity: 'high'
        }],
        effectiveFrom: new Date(),
        reviewDue: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        owner: systemUser._id,
        version: '1.0',
        tags: ['compliance', 'data_usage']
      });
      
      await defaultPolicy.save();
      console.log('Default policy created successfully');
    }
    
    // Get real compliance data from database
    const [
      complianceSummary,
      auditLogs,
      violations,
      policies
    ] = await Promise.all([
      UniversityAudit.getComplianceSummary(startDate, endDate),
      UniversityAudit.getRecentLogs({
        limit: parseInt(limit),
        offset: parseInt(offset),
        search,
        startDate,
        endDate
      }),
      UniversityViolation.getViolations({
        limit: 25,
        search,
        startDate,
        endDate,
        status: ['open', 'investigating', 'escalated']
      }),
      UniversityPolicy.find({ status: 'active' })
        .select('name status updatedAt')
        .sort({ updatedAt: -1 })
        .limit(10)
    ]);

    // Format audit logs for frontend
    const formattedAuditLogs = auditLogs.map(log => ({
      id: log._id.toString(),
      timestamp: log.createdAt.toISOString(),
      user: log.userEmail || 'System',
      action: log.action.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
      resource: log.resource,
      result: log.result,
      ipAddress: log.ipAddress || 'N/A',
      userAgent: log.userAgent || 'N/A',
      details: log.details
    }));

    // Format violations for frontend
    const formattedViolations = violations.map(violation => ({
      id: violation._id.toString(),
      timestamp: violation.createdAt.toISOString(),
      user: violation.userEmail || 'Unknown',
      department: violation.department || 'Unknown',
      violation: violation.title,
      severity: violation.severity,
      status: violation.status,
      description: violation.description
    }));

    // Format policies for frontend
    const formattedPolicies = policies.map(policy => ({
      id: policy._id.toString(),
      name: policy.name,
      status: policy.status,
      lastUpdated: policy.updatedAt.toISOString()
    }));

    const complianceData = {
      summary: {
        totalAuditLogs: complianceSummary.totalAuditLogs,
        activeViolations: complianceSummary.activeViolations,
        complianceScore: complianceSummary.complianceScore,
        lastAuditDate: complianceSummary.lastAuditDate
      },
      auditLogs: formattedAuditLogs,
      violations: formattedViolations,
      policies: formattedPolicies
    };
    
    res.json({
      success: true,
      data: complianceData
    });
  } catch (error) {
    console.error('Compliance data error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch compliance data',
      error: error.message
    });
  }
});

// GET /api/university/admin/compliance/export - Export compliance audit logs
router.get('/compliance/export', async (req, res) => {
  try {
    const { startDate, endDate, format = 'csv' } = req.query;
    
    // Get all audit logs for export
    const auditLogs = await UniversityAudit.find({
      ...(startDate || endDate ? {
        createdAt: {
          ...(startDate ? { $gte: new Date(startDate) } : {}),
          ...(endDate ? { $lte: new Date(endDate) } : {})
        }
      } : {})
    })
    .populate('userId', 'name email')
    .sort({ createdAt: -1 })
    .lean();

    if (format === 'xlsx' || format === 'excel') {
      // Create Excel workbook
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Audit Logs');

      // Define columns
      worksheet.columns = [
        { header: 'Timestamp', key: 'timestamp' },
        { header: 'User', key: 'user' },
        { header: 'Action', key: 'action' },
        { header: 'Resource', key: 'resource' },
        { header: 'Result', key: 'result' },
        { header: 'IP Address', key: 'ipAddress' },
        { header: 'User Agent', key: 'userAgent' },
        { header: 'Details', key: 'details' },
        { header: 'Risk Level', key: 'riskLevel' }
      ];

      // Add data rows
      const excelData = auditLogs.map(log => ({
        timestamp: log.createdAt.toISOString(),
        user: log.userId?.name || log.userId?.email || 'System',
        action: log.action,
        resource: log.resource,
        result: log.result,
        ipAddress: log.ipAddress || 'N/A',
        userAgent: log.userAgent || 'N/A',
        details: log.details || '',
        riskLevel: log.riskLevel || 'low'
      }));

      worksheet.addRows(excelData);

      // Auto-fit columns
      worksheet.columns.forEach(column => {
        if (column.header) {
          column.width = Math.max(12, column.header.length + 2);
        }
      });

      // Generate Excel buffer
      const excelBuffer = await workbook.xlsx.writeBuffer();
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="audit-logs-${new Date().toISOString().split('T')[0]}.xlsx"`);
      res.send(excelBuffer);
    } else if (format === 'csv') {
      // Create CSV content
      const csvHeader = 'Timestamp,User,Action,Resource,Result,IP Address,User Agent,Details,Risk Level\n';
      const csvData = auditLogs.map(log =>
        `"${log.createdAt.toISOString()}","${log.userId?.name || log.userId?.email || 'System'}","${log.action}","${log.resource}","${log.result}","${log.ipAddress || 'N/A'}","${(log.userAgent || 'N/A').replace(/"/g, '""')}","${(log.details || '').replace(/"/g, '""')}","${log.riskLevel || 'low'}"`
      ).join('\n');

      const csvContent = csvHeader + csvData;

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="audit-logs-${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    } else {
      // Return JSON format
      res.json({
        success: true,
        data: auditLogs,
        totalRecords: auditLogs.length,
        exportDate: new Date().toISOString()
      });
    }

  } catch (error) {
    console.error('Compliance export error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export compliance data',
      error: error.message
    });
  }
});

// POST /api/university/admin/compliance/report - Generate compliance report
router.post('/compliance/report', async (req, res) => {
  try {
    const { reportType = 'summary', startDate, endDate, includeDetails = false } = req.body;
    const { format = 'xlsx' } = req.query;
    
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();
    
    // Get comprehensive compliance data
    const [
      complianceSummary,
      auditStats,
      violationStats,
      policyStats
    ] = await Promise.all([
      UniversityAudit.getComplianceSummary(start, end),
      UniversityAudit.aggregate([
        {
          $match: {
            createdAt: { $gte: start, $lte: end }
          }
        },
        {
          $group: {
            _id: {
              action: '$action',
              result: '$result'
            },
            count: { $sum: 1 }
          }
        }
      ]),
      UniversityViolation.aggregate([
        {
          $match: {
            createdAt: { $gte: start, $lte: end }
          }
        },
        {
          $group: {
            _id: {
              severity: '$severity',
              status: '$status'
            },
            count: { $sum: 1 }
          }
        }
      ]),
      UniversityPolicy.getComplianceSummary()
    ]);

    const report = {
      reportType,
      generatedAt: new Date().toISOString(),
      period: {
        startDate: start.toISOString(),
        endDate: end.toISOString()
      },
      summary: complianceSummary,
      auditStatistics: auditStats,
      violationBreakdown: violationStats,
      policyOverview: policyStats,
      recommendations: [
        complianceSummary.complianceScore < 90 ? 'Review high-risk audit logs and address compliance gaps' : null,
        complianceSummary.activeViolations > 10 ? 'Investigate and resolve active policy violations' : null,
        'Regularly review and update compliance policies',
        'Conduct user training on data usage policies'
      ].filter(Boolean)
    };

    // Log the report generation
    await UniversityAudit.logEvent({
      action: 'compliance_report_generated',
      resource: 'Compliance',
      result: 'success',
      userEmail: req.user?.email || 'System',
      userRole: 'admin',
      details: `Generated ${reportType} compliance report for period ${start.toDateString()} to ${end.toDateString()}`,
      riskLevel: 'low'
    });

    if (format === 'xlsx' || format === 'excel') {
      // Create Excel workbook
      const workbook = new ExcelJS.Workbook();

      // Summary Sheet
      const summarySheet = workbook.addWorksheet('Summary');
      summarySheet.columns = [
        { header: 'Metric', key: 'metric' },
        { header: 'Value', key: 'value' }
      ];

      summarySheet.addRows([
        { metric: 'Compliance Score', value: complianceSummary.complianceScore + '%' },
        { metric: 'Total Audit Logs', value: complianceSummary.totalLogs },
        { metric: 'Active Violations', value: complianceSummary.activeViolations },
        { metric: 'Report Period', value: `${start.toLocaleDateString()} - ${end.toLocaleDateString()}` },
        { metric: 'Generated At', value: new Date().toLocaleString() }
      ]);

      // Audit Statistics Sheet
      const auditSheet = workbook.addWorksheet('Audit Statistics');
      auditSheet.columns = [
        { header: 'Action', key: 'action' },
        { header: 'Result', key: 'result' },
        { header: 'Count', key: 'count' }
      ];

      auditStats.forEach(stat => {
        auditSheet.addRow({
          action: stat._id.action,
          result: stat._id.result,
          count: stat.count
        });
      });

      // Violations Sheet
      const violationsSheet = workbook.addWorksheet('Violations');
      violationsSheet.columns = [
        { header: 'Severity', key: 'severity' },
        { header: 'Status', key: 'status' },
        { header: 'Count', key: 'count' }
      ];

      violationStats.forEach(stat => {
        violationsSheet.addRow({
          severity: stat._id.severity,
          status: stat._id.status,
          count: stat.count
        });
      });

      // Recommendations Sheet
      const recommendationsSheet = workbook.addWorksheet('Recommendations');
      recommendationsSheet.columns = [
        { header: 'Recommendation', key: 'recommendation' }
      ];

      report.recommendations.forEach(rec => {
        recommendationsSheet.addRow({ recommendation: rec });
      });

      // Auto-fit columns
      workbook.eachSheet(worksheet => {
        worksheet.columns.forEach(column => {
          column.width = Math.max(12, column.header ? column.header.length + 2 : 12);
        });
      });

      const excelBuffer = await workbook.xlsx.writeBuffer();
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="compliance-report-${new Date().toISOString().split('T')[0]}.xlsx"`);
      res.send(excelBuffer);
    } else {
      res.json({
        success: true,
        data: report
      });
    }

  } catch (error) {
    console.error('Compliance report error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate compliance report',
      error: error.message
    });
  }
});

// Export users data - COMPREHENSIVE EXPORT WITH ALL INFORMATION
router.get('/users/export', async (req, res) => {
  try {
    const { format = 'xlsx' } = req.query;
    const users = await User.find().select('-password -refreshToken').lean();

    // Create COMPREHENSIVE CSV content with ALL user information
    const csvHeader = [
      'Name',
      'Email',
      'Username',
      'Role',
      'Department',
      'Status',
      'Email Verified',
      'Monthly Budget ($)',
      'Daily Token Limit',
      'Current Spent ($)',
      'Tokens Used',
      'Total Requests',
      'Total Cost ($)',
      'Average Latency (ms)',
      'Last Active',
      'Account Created',
      'Last Updated',
      'Provider',
      'Avatar URL',
      'Login Count',
      'Last Login IP',
      'Preferences',
      'Plugin Settings'
    ].join(',') + '\n';

    const csvRows = users.map(user => {
      // Safely access nested properties with defaults
      const quota = user.quota || {};
      const stats = user.stats || {};
      const preferences = user.preferences ? JSON.stringify(user.preferences).replace(/"/g, '""') : '';
      const plugins = user.plugins ? JSON.stringify(user.plugins).replace(/"/g, '""') : '';

      return [
        `"${user.name || ''}"`,
        `"${user.email || ''}"`,
        `"${user.username || ''}"`,
        `"${user.role || 'user'}"`,
        `"${user.department || 'Unassigned'}"`,
        `"${user.isEnabled !== undefined ? (user.isEnabled ? 'Active' : 'Inactive') : 'Active'}"`,
        `"${user.emailVerified ? 'Yes' : 'No'}"`,
        `"${quota.monthlyBudget || 0}"`,
        `"${quota.dailyTokenLimit || 0}"`,
        `"${quota.currentSpent || 0}"`,
        `"${quota.tokensUsed || 0}"`,
        `"${stats.totalRequests || 0}"`,
        `"${stats.totalCost || 0}"`,
        `"${stats.averageLatency || 0}"`,
        `"${stats.lastActive ? new Date(stats.lastActive).toISOString() : 'Never'}"`,
        `"${user.createdAt ? new Date(user.createdAt).toISOString() : ''}"`,
        `"${user.updatedAt ? new Date(user.updatedAt).toISOString() : ''}"`,
        `"${user.provider || 'local'}"`,
        `"${user.avatar || ''}"`,
        `"${user.loginCount || 0}"`,
        `"${user.lastLoginIP || 'N/A'}"`,
        `"${preferences}"`,
        `"${plugins}"`
      ].join(',');
    }).join('\n');

    if (format === 'xlsx' || format === 'excel') {
      // Create Excel workbook
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('University Users Data');

      // Define columns with proper widths
      worksheet.columns = [
        { header: 'Name', key: 'name', width: 20 },
        { header: 'Email', key: 'email', width: 25 },
        { header: 'Username', key: 'username', width: 20 },
        { header: 'Role', key: 'role', width: 15 },
        { header: 'Department', key: 'department', width: 20 },
        { header: 'Status', key: 'status', width: 12 },
        { header: 'Email Verified', key: 'emailVerified', width: 15 },
        { header: 'Monthly Budget ($)', key: 'monthlyBudget', width: 18 },
        { header: 'Daily Token Limit', key: 'dailyTokenLimit', width: 18 },
        { header: 'Current Spent ($)', key: 'currentSpent', width: 16 },
        { header: 'Tokens Used', key: 'tokensUsed', width: 15 },
        { header: 'Total Requests', key: 'totalRequests', width: 16 },
        { header: 'Total Cost ($)', key: 'totalCost', width: 14 },
        { header: 'Average Latency (ms)', key: 'averageLatency', width: 18 },
        { header: 'Last Active', key: 'lastActive', width: 18 },
        { header: 'Account Created', key: 'createdAt', width: 18 },
        { header: 'Last Updated', key: 'updatedAt', width: 18 },
        { header: 'Provider', key: 'provider', width: 12 },
        { header: 'Avatar URL', key: 'avatar', width: 30 },
        { header: 'Login Count', key: 'loginCount', width: 12 },
        { header: 'Last Login IP', key: 'lastLoginIP', width: 15 },
        { header: 'Preferences', key: 'preferences', width: 40 },
        { header: 'Plugin Settings', key: 'plugins', width: 40 }
      ];

      // Add data rows
      const userData = users.map(user => {
        const quota = user.quota || {};
        const stats = user.stats || {};

        return {
          name: user.name || '',
          email: user.email || '',
          username: user.username || '',
          role: user.role || 'user',
          department: user.department || 'Unassigned',
          status: user.isEnabled !== undefined ? (user.isEnabled ? 'Active' : 'Inactive') : 'Active',
          emailVerified: user.emailVerified ? 'Yes' : 'No',
          monthlyBudget: quota.monthlyBudget || 0,
          dailyTokenLimit: quota.dailyTokenLimit || 0,
          currentSpent: quota.currentSpent || 0,
          tokensUsed: quota.tokensUsed || 0,
          totalRequests: stats.totalRequests || 0,
          totalCost: stats.totalCost || 0,
          averageLatency: stats.averageLatency || 0,
          lastActive: stats.lastActive ? new Date(stats.lastActive).toLocaleDateString() : 'Never',
          createdAt: user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '',
          updatedAt: user.updatedAt ? new Date(user.updatedAt).toLocaleDateString() : '',
          provider: user.provider || 'local',
          avatar: user.avatar || '',
          loginCount: user.loginCount || 0,
          lastLoginIP: user.lastLoginIP || 'N/A',
          preferences: JSON.stringify(user.preferences || {}),
          plugins: JSON.stringify(user.plugins || {})
        };
      });

      worksheet.addRows(userData);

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
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      });

      // Set header row height
      headerRow.height = 30;

      // Format numeric columns as currency
      const currencyColumns = [8, 9, 10, 13]; // Column indices for currency fields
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

      // Add summary statistics at the bottom
      const totalUsers = users.length;
      const activeUsers = users.filter(u => u.isEnabled !== false).length;
      const totalBudget = userData.reduce((sum, user) => sum + (user.monthlyBudget || 0), 0);
      const totalSpent = userData.reduce((sum, user) => sum + (user.totalCost || 0), 0);
      const totalRequests = userData.reduce((sum, user) => sum + (user.totalRequests || 0), 0);

      // Add empty row
      worksheet.addRow([]);

      // Add summary row
      const summaryRow = worksheet.addRow({
        name: 'SUMMARY',
        email: `Total Users: ${totalUsers}`,
        username: `Active Users: ${activeUsers}`,
        monthlyBudget: totalBudget,
        currentSpent: totalSpent,
        totalRequests: totalRequests,
        totalCost: totalSpent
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
      res.setHeader('Content-Disposition', `attachment; filename="university-users-export-${new Date().toISOString().split('T')[0]}.xlsx"`);
      res.send(excelBuffer);
    } else {
      const csvContent = csvHeader + csvRows;

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="university-users-comprehensive-${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    }
  } catch (error) {
    console.error('Export users error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export users data',
      error: error.message
    });
  }
});

// User usage analytics
router.get('/analytics/user-usage', async (req, res) => {
  try {
    const { userId, timeframe = '7d' } = req.query;
    
    let dateFilter = {};
    const now = new Date();
    
    switch (timeframe) {
      case '1h':
        dateFilter = { $gte: new Date(now - 60 * 60 * 1000) };
        break;
      case '24h':
        dateFilter = { $gte: new Date(now - 24 * 60 * 60 * 1000) };
        break;
      case '7d':
        dateFilter = { $gte: new Date(now - 7 * 24 * 60 * 60 * 1000) };
        break;
      case '30d':
        dateFilter = { $gte: new Date(now - 30 * 24 * 60 * 60 * 1000) };
        break;
    }

    const usage = await UniversityUsage.aggregate([
      { 
        $match: { 
          userId: userId,
          requestTime: dateFilter
        } 
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: "%Y-%m-%d", date: "$requestTime" } }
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

    res.json({
      success: true,
      data: usage
    });
  } catch (error) {
    console.error('User usage analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get user usage analytics'
    });
  }
});

// User model analytics
router.get('/analytics/user-models', async (req, res) => {
  try {
    const { userId, timeframe = '7d' } = req.query;
    
    let dateFilter = {};
    const now = new Date();
    
    switch (timeframe) {
      case '1h':
        dateFilter = { $gte: new Date(now - 60 * 60 * 1000) };
        break;
      case '24h':
        dateFilter = { $gte: new Date(now - 24 * 60 * 60 * 1000) };
        break;
      case '7d':
        dateFilter = { $gte: new Date(now - 7 * 24 * 60 * 60 * 1000) };
        break;
      case '30d':
        dateFilter = { $gte: new Date(now - 30 * 24 * 60 * 60 * 1000) };
        break;
    }

    const models = await UniversityUsage.aggregate([
      { 
        $match: { 
          userId: userId,
          requestTime: dateFilter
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
    const modelsWithPercentage = models.map(model => ({
      model: model._id,
      requests: model.requests,
      cost: model.cost,
      tokens: model.tokens,
      percentage: totalRequests > 0 ? (model.requests / totalRequests) * 100 : 0
    }));

    res.json({
      success: true,
      data: modelsWithPercentage
    });
  } catch (error) {
    console.error('User model analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get user model analytics'
    });
  }
});

// ============================================
// REPORTS MANAGEMENT
// ============================================

// GET /api/university/admin/reports - Get all generated reports
router.get('/reports', async (req, res) => {
  try {
    const { page = 1, limit = 20, type, status, search } = req.query;
    
    // Build query filters
    const matchQuery = {};
    if (type && type !== 'all') matchQuery.type = type;
    if (status && status !== 'all') matchQuery.status = status;
    
    // Get real usage data to generate reports from
    const usageData = await UniversityUsage.aggregate([
      {
        $match: {
          requestTime: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        }
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$requestTime' } },
            department: '$department',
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

    // Generate actual reports based on real data
    const reports = [
      {
        id: 'usage-report-' + Date.now(),
        name: 'Monthly Usage Report',
        type: 'usage',
        description: 'Comprehensive usage analytics for the past 30 days',
        status: 'completed',
        createdDate: new Date().toISOString(),
        completedDate: new Date().toISOString(),
        fileSize: '2.3 MB',
        schedule: 'monthly',
        parameters: {
          dateRange: 'Last 30 days',
          departments: [...new Set(usageData.map(d => d._id.department))],
          metrics: ['Usage', 'Costs', 'Performance']
        },
        data: {
          totalRequests: usageData.reduce((sum, item) => sum + item.requestCount, 0),
          totalCost: usageData.reduce((sum, item) => sum + item.totalCost, 0),
          totalTokens: usageData.reduce((sum, item) => sum + item.totalTokens, 0),
          departmentBreakdown: usageData
        }
      },
      {
        id: 'cost-report-' + Date.now(),
        name: 'Cost Analysis Report',
        type: 'financial',
        description: 'Financial breakdown and cost analysis',
        status: 'completed',
        createdDate: new Date(Date.now() - 86400000).toISOString(),
        completedDate: new Date(Date.now() - 86400000).toISOString(),
        fileSize: '1.8 MB',
        schedule: 'weekly',
        parameters: {
          dateRange: 'Last 7 days',
          departments: ['All'],
          metrics: ['Costs', 'Budget']
        },
        data: {
          totalCost: usageData.reduce((sum, item) => sum + item.totalCost, 0),
          breakdown: usageData
        }
      }
    ];

    // Filter reports based on search
    let filteredReports = reports;
    if (search) {
      filteredReports = reports.filter(report => 
        report.name.toLowerCase().includes(search.toLowerCase()) ||
        report.description.toLowerCase().includes(search.toLowerCase())
      );
    }

    // Apply type and status filters
    if (type && type !== 'all') {
      filteredReports = filteredReports.filter(report => report.type === type);
    }
    if (status && status !== 'all') {
      filteredReports = filteredReports.filter(report => report.status === status);
    }

    // Pagination
    const startIndex = (page - 1) * limit;
    const paginatedReports = filteredReports.slice(startIndex, startIndex + parseInt(limit));

    // Report templates
    const templates = [
      {
        id: 'template-1',
        name: 'Usage Report Template',
        description: 'Standard usage analytics template',
        type: 'usage'
      },
      {
        id: 'template-2',
        name: 'Financial Report Template',
        description: 'Cost analysis and budget tracking template',
        type: 'financial'
      }
    ];

    res.json({
      success: true,
      data: {
        reports: paginatedReports,
        templates: templates,
        pagination: {
          current: parseInt(page),
          total: Math.ceil(filteredReports.length / limit),
          count: paginatedReports.length,
          totalRecords: filteredReports.length
        }
      }
    });
  } catch (error) {
    console.error('Reports fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch reports',
      error: error.message
    });
  }
});

// POST /api/university/admin/reports - Generate new report
router.post('/reports', async (req, res) => {
  try {
    const { name, type, description, parameters } = req.body;
    
    // Generate report based on current data
    const reportData = await UniversityUsage.aggregate([
      {
        $match: {
          requestTime: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        }
      },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          totalCost: { $sum: '$cost.total' },
          totalTokens: { $sum: '$tokensUsed.total' }
        }
      }
    ]);

    const newReport = {
      id: 'custom-report-' + Date.now(),
      name,
      type,
      description,
      status: 'completed',
      createdDate: new Date().toISOString(),
      completedDate: new Date().toISOString(),
      fileSize: '1.2 MB',
      parameters,
      data: reportData[0] || { totalRequests: 0, totalCost: 0, totalTokens: 0 }
    };

    res.json({
      success: true,
      data: { report: newReport },
      message: 'Report generated successfully'
    });
  } catch (error) {
    console.error('Report generation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate report',
      error: error.message
    });
  }
});

// GET /api/university/admin/settings - Get real system settings from database
router.get('/settings', async (req, res) => {
  try {
    // Get real system settings from database
    const settings = await UniversitySettings.getSettings();
    
    // Get some additional real-time metrics to enhance settings display
    const [userCount, recentUsage] = await Promise.all([
      User.countDocuments(),
      UniversityUsage.find().sort({ requestTime: -1 }).limit(10).lean()
    ]);
    
    // Add some computed fields for the frontend
    const settingsData = {
      ...settings.toObject(),
      systemInfo: {
        totalUsers: userCount,
        recentActivity: recentUsage.length,
        lastUpdated: settings.updatedAt,
        systemHealth: 'healthy',
        version: settings.version
      }
    };
    
    res.json({
      success: true,
      data: settingsData
    });
  } catch (error) {
    console.error('Settings fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch settings',
      error: error.message
    });
  }
});

// PUT /api/university/admin/settings - Update system settings with database persistence
router.put('/settings', async (req, res) => {
  try {
    const { settings } = req.body;
    
    // Update settings in database using our model
    const updatedSettings = await UniversitySettings.updateSettings(settings);
    
    // Get additional real-time metrics for response
    const [userCount, recentUsage] = await Promise.all([
      User.countDocuments(),
      UniversityUsage.find().sort({ requestTime: -1 }).limit(10).lean()
    ]);
    
    // Prepare response with updated data and computed fields
    const responseData = {
      ...updatedSettings.toObject(),
      systemInfo: {
        totalUsers: userCount,
        recentActivity: recentUsage.length,
        lastUpdated: updatedSettings.updatedAt,
        systemHealth: 'healthy',
        version: updatedSettings.version
      }
    };
    
    res.json({
      success: true,
      message: 'Settings updated successfully',
      data: responseData
    });
  } catch (error) {
    console.error('Settings update error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update settings',
      error: error.message
    });
  }
});

// ============================================
// SUBSCRIPTION & FINANCIAL MANAGEMENT
// ============================================

// GET /api/university/admin/subscription - Subscription and financial data
router.get('/subscription', async (req, res) => {
  try {
    // Get real-time subscription data with error handling
    const [
      totalUsers,
      departmentBreakdown,
      costAnalysis,
      usageStats
    ] = await Promise.all([
      User.countDocuments().catch(() => 0), // Fallback to 0 if query fails
      UniversityUsage.aggregate([
        {
          $group: {
            _id: '$university.department',
            userCount: { $addToSet: '$user' },
            totalCost: { $sum: '$cost' },
            totalRequests: { $sum: '$requestCount' },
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
        }
      ]).catch(() => []), // Fallback to empty array
      UniversityUsage.aggregate([
        {
          $group: {
            _id: null,
            totalCost: { $sum: '$cost' },
            totalRequests: { $sum: '$requestCount' },
            averageCostPerRequest: { $avg: '$cost' }
          }
        }
      ]).catch(() => [{ totalCost: 0, totalRequests: 0, averageCostPerRequest: 0 }]), // Fallback data
      UniversityUsage.aggregate([
        {
          $group: {
            _id: '$model',
            requests: { $sum: '$requestCount' },
            cost: { $sum: '$cost' }
          }
        },
        { $sort: { requests: -1 } }
      ]).catch(() => []) // Fallback to empty array
    ]);

    // Get current plan details (from config or database)
    const currentPlan = 'pro'; // This could come from university settings
    const billingPeriod = 'monthly'; // From university settings
    
    // Calculate next billing date (30 days from now for monthly)
    const nextBilling = new Date();
    nextBilling.setDate(nextBilling.getDate() + 30);
    
    // Format department data with safety checks
    const departments = (departmentBreakdown || []).map(dept => ({
      id: dept._id || 'unknown',
      name: dept._id || 'Unknown Department',
      userCount: dept.userCount || 0,
      totalCost: dept.totalCost || 0,
      totalRequests: dept.totalRequests || 0,
      avgLatency: dept.avgLatency || 0
    }));

    // Calculate billing and pricing with safety checks
    const safeTotal = typeof totalUsers === 'number' ? totalUsers : 0;
    const pricePerUser = currentPlan === 'basic' ? 15 : currentPlan === 'pro' ? 30 : 50;
    const monthlyCost = safeTotal * pricePerUser;
    const annualCost = Math.round(monthlyCost * 12 * 0.8); // 20% discount
    const annualMonthlyCost = Math.round(annualCost / 12);

    // Get usage statistics with fallback
    const totalCostAnalysis = (Array.isArray(costAnalysis) && costAnalysis[0]) || 
                              { totalCost: 0, totalRequests: 0, averageCostPerRequest: 0 };
    
    res.json({
      success: true,
      data: {
        currentPlan,
        totalUsers: safeTotal,
        billingPeriod,
        nextBilling: nextBilling.toISOString().split('T')[0],
        departments,
        pricing: {
          pricePerUser,
          monthlyCost,
          annualCost,
          annualMonthlyCost
        },
        costs: {
          totalSpend: totalCostAnalysis.totalCost || 0,
          averageCostPerRequest: totalCostAnalysis.averageCostPerRequest || 0,
          monthlyTrend: 0 // Would calculate from historical data
        },
        usage: {
          totalRequests: totalCostAnalysis.totalRequests || 0,
          modelBreakdown: Array.isArray(usageStats) ? usageStats : []
        }
      }
    });
  } catch (error) {
    console.error('Subscription data error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch subscription data',
      error: error.message
    });
  }
});

// GET /api/university/admin/subscription/invoices - List all invoices
router.get('/subscription/invoices', async (req, res) => {
  try {
    const { page = 1, limit = 20, status, startDate, endDate } = req.query;
    
    // For now, return mock invoice data - in production this would come from your billing provider
    const mockInvoices = [
      {
        id: 'INV-2024-001',
        invoiceNumber: 'INV-2024-001',
        date: '2024-01-01',
        dueDate: '2024-01-31',
        amount: 6750,
        status: 'paid',
        description: 'University LibreChat Subscription - January 2024',
        period: 'January 2024',
        items: [
          { description: '150 Users × €45/user', quantity: 150, unitPrice: 45, total: 6750 }
        ]
      },
      {
        id: 'INV-2023-012',
        invoiceNumber: 'INV-2023-012',
        date: '2023-12-01',
        dueDate: '2023-12-31',
        amount: 6750,
        status: 'paid',
        description: 'University LibreChat Subscription - December 2023',
        period: 'December 2023',
        items: [
          { description: '150 Users × €45/user', quantity: 150, unitPrice: 45, total: 6750 }
        ]
      },
      {
        id: 'INV-2023-011',
        invoiceNumber: 'INV-2023-011',
        date: '2023-11-01',
        dueDate: '2023-11-30',
        amount: 6750,
        status: 'paid',
        description: 'University LibreChat Subscription - November 2023',
        period: 'November 2023',
        items: [
          { description: '150 Users × €45/user', quantity: 150, unitPrice: 45, total: 6750 }
        ]
      }
    ];

    let filteredInvoices = mockInvoices;
    
    // Apply status filter
    if (status) {
      filteredInvoices = filteredInvoices.filter(inv => inv.status === status);
    }
    
    // Apply date filters
    if (startDate) {
      filteredInvoices = filteredInvoices.filter(inv => new Date(inv.date) >= new Date(startDate));
    }
    
    if (endDate) {
      filteredInvoices = filteredInvoices.filter(inv => new Date(inv.date) <= new Date(endDate));
    }

    // Apply pagination
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    const paginatedInvoices = filteredInvoices.slice(startIndex, endIndex);

    res.json({
      success: true,
      data: {
        invoices: paginatedInvoices,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(filteredInvoices.length / limit),
          totalItems: filteredInvoices.length,
          itemsPerPage: parseInt(limit)
        }
      }
    });

  } catch (error) {
    console.error('Invoice list error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch invoices',
      error: error.message
    });
  }
});

// GET /api/university/admin/subscription/invoices/:invoiceId/download - Download invoice as Excel
router.get('/subscription/invoices/:invoiceId/download', async (req, res) => {
  try {
    const { invoiceId } = req.params;
    const { format = 'xlsx' } = req.query;

    // Mock invoice data - in production this would fetch from database
    const invoiceData = {
      'INV-2024-001': {
        id: 'INV-2024-001',
        invoiceNumber: 'INV-2024-001',
        date: '2024-01-01',
        dueDate: '2024-01-31',
        amount: 6750,
        status: 'paid',
        description: 'University LibreChat Subscription - January 2024',
        period: 'January 2024',
        customer: {
          name: 'University Name',
          address: '123 University Ave',
          city: 'University City',
          email: 'billing@university.edu',
          taxId: 'TAX123456789'
        },
        items: [
          { description: '150 Users × €45/user', quantity: 150, unitPrice: 45, total: 6750 }
        ],
        subtotal: 6750,
        tax: 0,
        total: 6750
      },
      'INV-2023-012': {
        id: 'INV-2023-012',
        invoiceNumber: 'INV-2023-012',
        date: '2023-12-01',
        dueDate: '2023-12-31',
        amount: 6750,
        status: 'paid',
        description: 'University LibreChat Subscription - December 2023',
        period: 'December 2023',
        customer: {
          name: 'University Name',
          address: '123 University Ave',
          city: 'University City',
          email: 'billing@university.edu',
          taxId: 'TAX123456789'
        },
        items: [
          { description: '150 Users × €45/user', quantity: 150, unitPrice: 45, total: 6750 }
        ],
        subtotal: 6750,
        tax: 0,
        total: 6750
      },
      'INV-2023-011': {
        id: 'INV-2023-011',
        invoiceNumber: 'INV-2023-011',
        date: '2023-11-01',
        dueDate: '2023-11-30',
        amount: 6750,
        status: 'paid',
        description: 'University LibreChat Subscription - November 2023',
        period: 'November 2023',
        customer: {
          name: 'University Name',
          address: '123 University Ave',
          city: 'University City',
          email: 'billing@university.edu',
          taxId: 'TAX123456789'
        },
        items: [
          { description: '150 Users × €45/user', quantity: 150, unitPrice: 45, total: 6750 }
        ],
        subtotal: 6750,
        tax: 0,
        total: 6750
      }
    };

    const invoice = invoiceData[invoiceId];
    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found',
        error: `Invoice ${invoiceId} does not exist`
      });
    }

    if (format === 'xlsx') {
      const ExcelJS = require('exceljs');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Invoice');

      // Set column widths
      worksheet.columns = [
        { header: '', key: 'label', width: 25 },
        { header: '', key: 'value', width: 30 },
        { header: '', key: 'empty1', width: 5 },
        { header: '', key: 'itemDesc', width: 35 },
        { header: '', key: 'qty', width: 10 },
        { header: '', key: 'price', width: 12 },
        { header: '', key: 'total', width: 12 }
      ];

      // Invoice Header
      worksheet.mergeCells('A1:G1');
      worksheet.getCell('A1').value = 'INVOICE';
      worksheet.getCell('A1').font = { size: 24, bold: true };
      worksheet.getCell('A1').alignment = { horizontal: 'center' };
      worksheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4472C4' } };
      worksheet.getCell('A1').font = { ...worksheet.getCell('A1').font, color: { argb: 'FFFFFFFF' } };

      // Invoice Details
      worksheet.getCell('A3').value = 'Invoice Number:';
      worksheet.getCell('A3').font = { bold: true };
      worksheet.getCell('B3').value = invoice.invoiceNumber;

      worksheet.getCell('A4').value = 'Invoice Date:';
      worksheet.getCell('A4').font = { bold: true };
      worksheet.getCell('B4').value = new Date(invoice.date).toLocaleDateString();

      worksheet.getCell('A5').value = 'Due Date:';
      worksheet.getCell('A5').font = { bold: true };
      worksheet.getCell('B5').value = new Date(invoice.dueDate).toLocaleDateString();

      worksheet.getCell('A6').value = 'Status:';
      worksheet.getCell('A6').font = { bold: true };
      worksheet.getCell('B6').value = invoice.status.toUpperCase();

      // Customer Information
      worksheet.getCell('A8').value = 'Bill To:';
      worksheet.getCell('A8').font = { bold: true, size: 14 };
      worksheet.getCell('A9').value = invoice.customer.name;
      worksheet.getCell('A10').value = invoice.customer.address;
      worksheet.getCell('A11').value = invoice.customer.city;
      worksheet.getCell('A12').value = invoice.customer.email;
      worksheet.getCell('A13').value = `Tax ID: ${invoice.customer.taxId}`;

      // Line Items Header
      const itemHeaderRow = 15;
      worksheet.getCell(`D${itemHeaderRow}`).value = 'Description';
      worksheet.getCell(`E${itemHeaderRow}`).value = 'Quantity';
      worksheet.getCell(`F${itemHeaderRow}`).value = 'Unit Price';
      worksheet.getCell(`G${itemHeaderRow}`).value = 'Total';

      // Style header row
      const headerCells = [`D${itemHeaderRow}`, `E${itemHeaderRow}`, `F${itemHeaderRow}`, `G${itemHeaderRow}`];
      headerCells.forEach(cell => {
        worksheet.getCell(cell).font = { bold: true };
        worksheet.getCell(cell).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F3FF' } };
        worksheet.getCell(cell).border = {
          top: { style: 'thin' },
          bottom: { style: 'thin' },
          left: { style: 'thin' },
          right: { style: 'thin' }
        };
      });

      // Add line items
      let currentRow = itemHeaderRow + 1;
      invoice.items.forEach(item => {
        worksheet.getCell(`D${currentRow}`).value = item.description;
        worksheet.getCell(`E${currentRow}`).value = item.quantity;
        worksheet.getCell(`F${currentRow}`).value = `€${item.unitPrice}`;
        worksheet.getCell(`G${currentRow}`).value = `€${item.total}`;

        // Style item rows
        const itemCells = [`D${currentRow}`, `E${currentRow}`, `F${currentRow}`, `G${currentRow}`];
        itemCells.forEach(cell => {
          worksheet.getCell(cell).border = {
            top: { style: 'thin' },
            bottom: { style: 'thin' },
            left: { style: 'thin' },
            right: { style: 'thin' }
          };
        });

        currentRow++;
      });

      // Totals
      const totalsRow = currentRow + 1;
      worksheet.getCell(`F${totalsRow}`).value = 'Subtotal:';
      worksheet.getCell(`F${totalsRow}`).font = { bold: true };
      worksheet.getCell(`G${totalsRow}`).value = `€${invoice.subtotal}`;
      worksheet.getCell(`G${totalsRow}`).font = { bold: true };

      worksheet.getCell(`F${totalsRow + 1}`).value = 'Tax:';
      worksheet.getCell(`F${totalsRow + 1}`).font = { bold: true };
      worksheet.getCell(`G${totalsRow + 1}`).value = `€${invoice.tax}`;

      worksheet.getCell(`F${totalsRow + 2}`).value = 'TOTAL:';
      worksheet.getCell(`F${totalsRow + 2}`).font = { bold: true, size: 14 };
      worksheet.getCell(`G${totalsRow + 2}`).value = `€${invoice.total}`;
      worksheet.getCell(`G${totalsRow + 2}`).font = { bold: true, size: 14 };
      worksheet.getCell(`G${totalsRow + 2}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };

      // Footer
      const footerRow = totalsRow + 5;
      worksheet.getCell(`A${footerRow}`).value = 'Thank you for your business!';
      worksheet.getCell(`A${footerRow}`).font = { italic: true };
      worksheet.getCell(`A${footerRow + 1}`).value = `Generated on ${new Date().toLocaleDateString()}`;
      worksheet.getCell(`A${footerRow + 1}`).font = { size: 10, color: { argb: 'FF666666' } };

      // Set response headers
      const filename = `${invoice.invoiceNumber}.xlsx`;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

      // Write to response
      await workbook.xlsx.write(res);
      res.end();

    } else {
      // Return JSON format
      res.json({
        success: true,
        data: invoice
      });
    }

  } catch (error) {
    console.error('Invoice download error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to download invoice',
      error: error.message
    });
  }
});

module.exports = router;