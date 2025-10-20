const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher, logRoleInfo } = require('../../server/middleware/roles/university');
const asyncHandler = require('../../middleware/asyncHandler');
const {
  CompanyUsage,
  CompanyQuota,
  CompanyBudget,
  CompanyAudit,
  CompanyViolation,
  CompanyPolicy,
  CompanySettings,
  CompanyHelpers
} = require('../../models/company');
const { User } = require('../../db/models');
const ExcelJS = require('exceljs');

// Import refactored analytics services
const { getDashboardOverview } = require('../../services/companyMetrics');
const {
  getUserAnalytics,
  getUsageAnalytics,
  getCostSummary,
  getCostBreakdown,
  getTimeSeriesData,
  getUserActivityByDate,
  getUserModelUsage,
  getReportData,
  getCurrentPeriodSummary,
  getBusinessUnitBreakdown,
  getModelUsageBreakdown,
  getMonthlyTrend
} = require('../../services/analyticsAggregations');

const router = express.Router();


// Apply authentication and Company admin check to all routes
router.use(requireJwtAuth);
router.use(logRoleInfo);
router.use(checkAdminOrHigher);

// ============================================
// DASHBOARD OVERVIEW
// ============================================

// GET /api/Enterprise/admin/dashboard - Main dashboard metrics
// REFACTORED: Using companyMetrics.getDashboardOverview() service
router.get('/dashboard', async (req, res) => {
  try {
    console.log('[Dashboard] Request received with query:', req.query);
    const { timeframe = '24h' } = req.query;

    // Get user counts
    const [totalUsers, activeUsers] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ lastLoginIP: { $exists: true } })
    ]);

    console.log('[Dashboard] Fetching dashboard data for timeframe:', timeframe);

    // Use refactored service to get all dashboard metrics
    const dashboardData = await getDashboardOverview(timeframe, totalUsers, activeUsers);

    console.log('[Dashboard] Dashboard data retrieved successfully');

    res.json({
      success: true,
      data: {
        ...dashboardData,
        budgetSummary: [] // Keep for backward compatibility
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

// GET /api/Enterprise/admin/users - List all users with analytics
// REFACTORED: Using getUserAnalytics() service
router.get('/users', async (req, res) => {
  try {
    const {
      page = 1,
      limit = 50,
      businessUnit,
      role,
      search,
      sortBy = 'lastLogin',
      sortOrder = 'desc'
    } = req.query;

    // Build query
    const query = {};
    if (businessUnit) query.businessUnit = businessUnit;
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

    // Get usage analytics for each user (last 30 days) using refactored service
    const userIds = users.map(user => user._id);
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const usageStats = await getUserAnalytics(userIds, thirtyDaysAgo);
    
    // Get quota information
    const quotas = await CompanyQuota.find({ 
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
        businessUnit: user.businessUnit || 'General',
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

// GET /api/Enterprise/admin/users/:userId - Get detailed user info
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
    const analytics = await CompanyHelpers.getUserAnalytics(userId, parseInt(days));
    
    // Get quota information
    const quota = await CompanyQuota.findOne({ userId });
    
    // Get recent usage
    const recentUsage = await CompanyUsage.find({ userId })
      .sort({ requestTime: -1 })
      .limit(50)
      .lean();
    
    // Format user data to match frontend expectations
    const userData = {
      ...user.toObject(),
      businessUnit: user.businessUnit || 'General',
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

// PUT /api/Enterprise/admin/users/:userId - Update user basic info (role, businessUnit, status)
router.put('/users/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { role, businessUnit, status } = req.body;

    // Prepare update data
    const updateData = {};
    if (role !== undefined) updateData.role = role;
    if (businessUnit !== undefined) updateData.businessUnit = businessUnit;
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
    let quota = await CompanyQuota.findOne({ userId });
    if (!quota && role) {
      quota = await CompanyHelpers.initializeUserQuota(
        userId,
        role,
        businessUnit || user.businessUnit || CompanyHelpers.getBusinessUnitFromEmail(user.email)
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

// PUT /api/Enterprise/admin/users/:userId/quota - Update user quota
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
    
    let quota = await CompanyQuota.findOne({ userId });
    
    if (!quota) {
      // Create new quota if doesn't exist
      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found'
        });
      }
      
      quota = await CompanyHelpers.initializeUserQuota(
        userId,
        user.role,
        user.businessUnit || CompanyHelpers.getBusinessUnitFromEmail(user.email)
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

    // COMPLIANCE: Log quota changes to CompanyAudit for compliance tracking
    const user = await User.findById(userId).select('name email businessUnit');
    const changedFields = [];
    if (monthlyBudget !== undefined) changedFields.push(`monthlyBudget=$${monthlyBudget}`);
    if (dailyTokenLimit !== undefined) changedFields.push(`dailyTokenLimit=${dailyTokenLimit}`);
    if (unlimitedAccess !== undefined) changedFields.push(`unlimitedAccess=${unlimitedAccess}`);
    if (premiumQuota !== undefined) changedFields.push(`premiumQuota=$${premiumQuota}`);
    if (tokenQuota !== undefined) changedFields.push(`tokenQuota=${tokenQuota}`);
    if (dailyRequests !== undefined) changedFields.push(`dailyRequests=${dailyRequests}`);
    if (dailyTokens !== undefined) changedFields.push(`dailyTokens=${dailyTokens}`);

    if (changedFields.length > 0) {
      try {
        await CompanyAudit.logEvent({
          action: 'user_quota_updated',
          resource: 'User Quota',
          result: 'success',
          userId: req.user?.id,
          userEmail: req.user?.email || 'Unknown Admin',
          userRole: req.user?.role || 'admin',
          businessUnit: user?.businessUnit || 'Unknown',
          details: `Admin updated quota for user ${user?.name || user?.email || userId}: ${changedFields.join(', ')}`,
          riskLevel: unlimitedAccess === true ? 'high' : 'medium',
          metadata: {
            targetUserId: userId.toString(),
            targetUserEmail: user?.email,
            targetUserName: user?.name,
            changes: {
              monthlyBudget,
              dailyTokenLimit,
              unlimitedAccess,
              premiumQuota,
              tokenQuota,
              dailyRequests,
              dailyTokens
            }
          }
        });
      } catch (auditError) {
        console.error('[QuotaUpdate] Compliance logging failed:', auditError);
        // Don't fail the request if audit logging fails
      }
    }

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

// GET /api/Enterprise/admin/analytics/usage - Usage analytics
// REFACTORED: Using getUsageAnalytics() service
router.get('/analytics/usage', asyncHandler(async (req, res) => {
  const {
    startDate,
    endDate,
    groupBy = 'day',
    businessUnit,
    model,
    userRole
  } = req.query;

  const start = startDate ? new Date(startDate) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const end = endDate ? new Date(endDate) : new Date();

  // Build additional filters
  const additionalFilters = {};
  if (businessUnit) additionalFilters.businessUnit = businessUnit;
  if (model) additionalFilters.model = model;
  if (userRole) additionalFilters.userRole = userRole;

  // Use refactored service to get usage analytics
  const analytics = await getUsageAnalytics(start, end, groupBy, additionalFilters);

  res.json({
    success: true,
    data: {
      analytics,
      filters: {
        startDate: start,
        endDate: end,
        groupBy,
        businessUnit,
        model,
        userRole
      }
    }
  });
}));

// GET /api/Enterprise/admin/analytics/costs - Cost analysis
// REFACTORED: Using getCostSummary(), getCostBreakdown(), and getTimeSeriesData() services
router.get('/analytics/costs', asyncHandler(async (req, res) => {
  const { days = 30 } = req.query;
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - parseInt(days));

  // Use refactored services to get all cost analytics in parallel
  const [
    totalCosts,
    departmentCosts,
    modelCosts,
    dailyCosts
  ] = await Promise.all([
    getCostSummary(startDate),
    getCostBreakdown(startDate, 'businessUnit'),
    getCostBreakdown(startDate, 'model'),
    getTimeSeriesData(startDate, '%Y-%m-%d')
  ]);

  res.json({
    success: true,
    data: {
      summary: totalCosts,
      departmentBreakdown: departmentCosts,
      modelBreakdown: modelCosts,
      dailyTrend: dailyCosts
    }
  });
}));

// GET /api/Enterprise/admin/compliance - Real compliance and audit data
router.get('/compliance', asyncHandler(async (req, res) => {
  const { limit = 50, offset = 0, search, startDate, endDate } = req.query;
    
    // Initialize default policies if none exist
    const policyCount = await CompanyPolicy.countDocuments();
    if (policyCount === 0) {
      console.log('No policies found, creating default compliance policies...');
      
      // Find or create a system user for policy ownership
      let systemUser = await User.findOne({ email: 'system@Company.ai' });
      if (!systemUser) {
        systemUser = await User.create({
          email: 'system@Company.ai',
          name: 'System',
          username: 'system',
          role: 'ADMIN'
        });
        console.log('Created system user for policy ownership');
      }
      
      // Create some basic default policies
      const defaultPolicy = new CompanyPolicy({
        name: 'Data Usage Policy',
        policyId: 'DUP-001',
        category: 'data_usage',
        status: 'active',
        description: 'Defines acceptable use of AI models and data processing within the Company system',
        content: 'This policy outlines acceptable use of artificial intelligence models.',
        objectives: ['Ensure FERPA compliance', 'Protect Company data'],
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
      CompanyAudit.getComplianceSummary(startDate, endDate),
      // ONLY GET AI-RELATED AUDIT LOGS (filter at database level for efficiency)
      CompanyAudit.find({
        action: { $in: ['ai_chat_response', 'ai_chat_request'] }
      })
        .sort({ createdAt: -1 })
        .limit(parseInt(limit))
        .skip(parseInt(offset))
        .lean(),
      CompanyViolation.getViolations({
        limit: 25,
        search,
        startDate,
        endDate,
        status: ['open', 'investigating', 'escalated']
      }),
      CompanyPolicy.find({ status: 'active' })
        .select('name status updatedAt')
        .sort({ updatedAt: -1 })
        .limit(10)
    ]);

    console.log(`[Compliance] Retrieved ${auditLogs.length} audit logs from database`);
    if (auditLogs.length > 0) {
      console.log('[Compliance] First log:', { action: auditLogs[0].action, userId: auditLogs[0].userId, createdAt: auditLogs[0].createdAt });
    }

    // Format audit logs for frontend
    const formattedAuditLogs = await Promise.all(auditLogs.map(async (log) => {
      // All logs here are ai_chat logs, so set actionType directly
      const actionType = 'ai_chat';
      
      console.log(`[Compliance] Processing AI log: action="${log.action}", userId="${log.userId}"`);

      // Enrich with AI activity data from CompanyUsage
      let aiActivityData = {};
      if (log.userId) {
        try {
          // Find matching CompanyUsage record within 5 seconds of the audit log
          // MIGRATION COMPLETE: Now using CompanyUsage model (saves to companyusages collection)
          const usageRecord = await CompanyUsage.findOne({
            userId: log.userId,
            createdAt: {
              $gte: new Date(log.createdAt.getTime() - 5000), // 5 seconds before
              $lte: new Date(log.createdAt.getTime() + 5000)  // 5 seconds after
            }
          }).sort({ createdAt: -1 }).limit(1);
          
          if (usageRecord) {
            aiActivityData = {
              modelUsed: usageRecord.model,
              provider: usageRecord.endpoint || usageRecord.modelTier || 'Unknown',
              tokensUsed: usageRecord.tokensUsed?.total || 0,
              cost: usageRecord.cost?.total || 0
            };
            console.log('[Compliance] Found matching CompanyUsage:', { model: usageRecord.model, tokens: usageRecord.tokensUsed?.total });
          } else {
            console.log('[Compliance] No matching CompanyUsage found for log');
          }
        } catch (err) {
          console.error('[Compliance] Error fetching AI activity data:', err.message);
        }
      } else {
        console.log('[Compliance] No userId for enrichment');
      }

      return {
        id: log._id.toString(),
        timestamp: log.createdAt.toISOString(),
        user: log.userEmail || 'System',
        userId: log.userId?.toString() || '',
        email: log.userEmail || 'N/A',
        businessUnit: log.businessUnit || log.department || 'Unknown', // GOLDEN RULE: businessUnit || department
        department: log.businessUnit || log.department || 'Unknown',   // Legacy field for backward compatibility
        userRole: log.userRole || 'employee', // Role field for compliance view
        action: log.action.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
        actionType: actionType,
        resource: log.resource,
        result: log.result,
        ipAddress: log.ipAddress || 'N/A',
        userAgent: log.userAgent || 'N/A',
        deviceType: log.userAgent?.includes('Mobile') ? 'mobile' : 'desktop',
        location: 'N/A',
        sessionId: log.sessionId || 'N/A',
        details: log.details,
        riskLevel: log.riskLevel || 'low',
        metadata: log.metadata,
        // AI Activity fields - properly named for frontend
        model: aiActivityData.modelUsed || undefined,
        tokens: aiActivityData.tokensUsed || undefined,
        cost: aiActivityData.cost || undefined
      };
    }));
    
    console.log(`[Compliance] Formatted ${formattedAuditLogs.length} audit logs, sending to frontend`);

    // Format violations for frontend
    const formattedViolations = violations.map(violation => ({
      id: violation._id.toString(),
      timestamp: violation.createdAt.toISOString(),
      user: violation.userEmail || 'Unknown',
      businessUnit: violation.businessUnit || 'Unknown',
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
}));

// ============================================
// NEW: AI ACTIVITY ENDPOINTS FOR COMPLIANCE
// ============================================

// GET /api/Enterprise/admin/compliance/ai-activity - Get AI activity summary
router.get('/compliance/ai-activity', asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const summary = await CompanyAudit.getAIActivitySummary(
    startDate ? new Date(startDate) : null,
    endDate ? new Date(endDate) : null
  );

  res.json({
    success: true,
    data: summary
  });
}));

// GET /api/Enterprise/admin/compliance/model-usage - Get model usage statistics
router.get('/compliance/model-usage', asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const stats = await CompanyAudit.getModelUsageStats(
    startDate ? new Date(startDate) : null,
    endDate ? new Date(endDate) : null
  );

  res.json({
    success: true,
    data: stats
  });
}));

// GET /api/Enterprise/admin/compliance/user-activity/:userId - Get user AI activity
router.get('/compliance/user-activity/:userId', asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { startDate, endDate } = req.query;

  const activity = await CompanyAudit.getUserAIActivity(
    userId,
    startDate ? new Date(startDate) : null,
    endDate ? new Date(endDate) : null
  );

  res.json({
    success: true,
    data: activity
  });
}));

// GET /api/Enterprise/admin/compliance/export - Export compliance audit logs
router.get('/compliance/export', asyncHandler(async (req, res) => {
  const { startDate, endDate, format = 'csv' } = req.query;
  
  // Get all audit logs for export
  const auditLogs = await CompanyAudit.find({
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
}));

// POST /api/Enterprise/admin/compliance/report - Generate compliance report
router.post('/compliance/report', asyncHandler(async (req, res) => {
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
      CompanyAudit.getComplianceSummary(start, end),
      CompanyAudit.aggregate([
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
      CompanyViolation.aggregate([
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
      CompanyPolicy.getComplianceSummary()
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
    await CompanyAudit.logEvent({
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
}));

// User usage analytics
// REFACTORED: Using getUserActivityByDate() service
router.get('/analytics/user-usage', asyncHandler(async (req, res) => {
  const { userId, timeframe = '7d' } = req.query;

  let startDate;
  const now = new Date();

  switch (timeframe) {
    case '1h':
      startDate = new Date(now - 60 * 60 * 1000);
      break;
    case '24h':
      startDate = new Date(now - 24 * 60 * 60 * 1000);
      break;
    case '7d':
      startDate = new Date(now - 7 * 24 * 60 * 60 * 1000);
      break;
    case '30d':
      startDate = new Date(now - 30 * 24 * 60 * 60 * 1000);
      break;
    default:
      startDate = new Date(now - 7 * 24 * 60 * 60 * 1000);
  }

  // Use refactored service to get user activity by date
  const usage = await getUserActivityByDate(userId, startDate, '%Y-%m-%d');

  res.json({
    success: true,
    data: usage
  });
}));

// User model analytics
// REFACTORED: Using getUserModelUsage() service
router.get('/analytics/user-models', asyncHandler(async (req, res) => {
  const { userId, timeframe = '7d' } = req.query;

  let startDate;
  const now = new Date();

  switch (timeframe) {
    case '1h':
      startDate = new Date(now - 60 * 60 * 1000);
      break;
    case '24h':
      startDate = new Date(now - 24 * 60 * 60 * 1000);
      break;
    case '7d':
      startDate = new Date(now - 7 * 24 * 60 * 60 * 1000);
      break;
    case '30d':
      startDate = new Date(now - 30 * 24 * 60 * 60 * 1000);
      break;
    default:
      startDate = new Date(now - 7 * 24 * 60 * 60 * 1000);
  }

  // Use refactored service to get user model usage
  const models = await getUserModelUsage(userId, startDate);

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
}));

// ============================================
// REPORTS MANAGEMENT
// ============================================

// GET /api/Enterprise/admin/reports - Get all generated reports
// REFACTORED: Using getReportData() service
router.get('/reports', asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, type, status, search } = req.query;

  // Build query filters
  const matchQuery = {};
  if (type && type !== 'all') matchQuery.type = type;
  if (status && status !== 'all') matchQuery.status = status;

  // Get real usage data to generate reports from using refactored service
  const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const usageData = await getReportData(startDate);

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
          businessUnits: [...new Set(usageData.map(d => d._id.businessUnit))],
          metrics: ['Usage', 'Costs', 'Performance']
        },
        data: {
          totalRequests: usageData.reduce((sum, item) => sum + item.requestCount, 0),
          totalCost: usageData.reduce((sum, item) => sum + item.totalCost, 0),
          totalTokens: usageData.reduce((sum, item) => sum + item.totalTokens, 0),
          businessUnitBreakdown: usageData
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
}));

// POST /api/Enterprise/admin/reports - Generate new report
// REFACTORED: Using getCurrentPeriodSummary() service
router.post('/reports', asyncHandler(async (req, res) => {
  const { name, type, description, parameters } = req.body;

  // Generate report based on current data using refactored service
  const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const endDate = new Date();
  const summaryData = await getCurrentPeriodSummary(startDate, endDate);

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
    data: summaryData
  };

  res.json({
    success: true,
    data: { report: newReport },
    message: 'Report generated successfully'
  });
}));

// GET /api/Enterprise/admin/settings - Get real system settings from database
router.get('/settings', asyncHandler(async (req, res) => {
    // Get real system settings from database
    const settings = await CompanySettings.getSettings();
    
    // Get some additional real-time metrics to enhance settings display
    const [userCount, recentUsage] = await Promise.all([
      User.countDocuments(),
      CompanyUsage.find().sort({ requestTime: -1 }).limit(10).lean()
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
}));

// PUT /api/Enterprise/admin/settings - Update system settings with database persistence
router.put('/settings', asyncHandler(async (req, res) => {
  const { settings } = req.body;
    
    // Update settings in database using our model
    const updatedSettings = await CompanySettings.updateSettings(settings);
    
    // Get additional real-time metrics for response
    const [userCount, recentUsage] = await Promise.all([
      User.countDocuments(),
      CompanyUsage.find().sort({ requestTime: -1 }).limit(10).lean()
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
    res.json({
      success: true,
      data: responseData,
      message: 'Settings updated successfully'
    });
}));

// ============================================
// SUBSCRIPTION & FINANCIAL MANAGEMENT
// ============================================

// GET /api/Enterprise/admin/subscription - Subscription and financial data
router.get('/subscription', asyncHandler(async (req, res) => {
  // NEW: Support time period filtering (30d, 90d, 6m, 12m, all)
  const { period = '30d' } = req.query;

    // Calculate date ranges based on selected period
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    let startDate = new Date();
    let monthsForTrend = 6; // Default to 6 months for trend data

    switch (period) {
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        monthsForTrend = 1;
        break;
      case '90d':
        startDate.setDate(startDate.getDate() - 90);
        monthsForTrend = 3;
        break;
      case '6m':
        startDate.setMonth(startDate.getMonth() - 6);
        monthsForTrend = 6;
        break;
      case '12m':
        startDate.setMonth(startDate.getMonth() - 12);
        monthsForTrend = 12;
        break;
      case 'all':
        startDate.setFullYear(2000); // All time - start from year 2000
        monthsForTrend = 12; // Show last 12 months for trends even in "all time"
        break;
      default:
        startDate.setDate(startDate.getDate() - 30);
        monthsForTrend = 1;
    }

    const startOfTrendPeriod = new Date(now.getFullYear(), now.getMonth() - monthsForTrend, 1);

    // Get real-time subscription data with error handling - Using refactored services
    // REFACTORED: Using getBusinessUnitBreakdown(), getCostSummary(), getModelUsageBreakdown(), getMonthlyTrend(), getCurrentPeriodSummary()
    const [
      totalUsers,
      businessUnitBreakdown,
      costAnalysis,
      usageStats,
      monthlyTrend,
      currentMonthStats
    ] = await Promise.all([
      User.countDocuments().catch(() => 0), // Fallback to 0 if query fails
      getBusinessUnitBreakdown(startDate).catch(() => []), // Refactored service
      getCostSummary(startDate).catch(() => ({ totalCost: 0, totalRequests: 0, averageCostPerRequest: 0 })), // Refactored service
      getModelUsageBreakdown(startDate).catch(() => []), // Refactored service
      getMonthlyTrend(startOfTrendPeriod).catch(() => []), // Refactored service
      getCurrentPeriodSummary(startOfMonth, new Date()).catch(() => ({ totalRequests: 0, totalCost: 0 })) // Refactored service
    ]);

    // Get current plan details (from Company settings or default to pro)
    let currentPlan = 'pro'; // Default to pro
    let CompanySettings = null;
    
    try {
      // Try to get Company settings to determine current plan
      const CompanySettings = require('../../models/company/CompanySettings');
      CompanySettings = await CompanySettings.findOne({});
      if (CompanySettings && CompanySettings.subscription && CompanySettings.subscription.currentPlan) {
        currentPlan = CompanySettings.subscription.currentPlan;
      }
    } catch (error) {
      console.log('Using default plan (pro) as no settings found');
    }
    
    const billingPeriod = CompanySettings?.subscription?.billingPeriod || 'monthly';
    
    // Define consistent pricing plans
    const PRICING_PLANS = {
      basic: { price: 25, features: ['Basic AI Access', 'Email Support', '50 Requests/Day'] },
      pro: { price: 45, features: ['Advanced Models', 'Priority Support', '200 Requests/Day'], popular: true },
      enterprise: { price: 75, features: ['All Models', '24/7 Support', 'Unlimited Requests'] }
    };
    
    // Calculate next billing date (30 days from now for monthly)
    const nextBilling = new Date();
    nextBilling.setDate(nextBilling.getDate() + 30);
    
    // Format business unit data with safety checks and plan-based pricing
    const businessUnits = (businessUnitBreakdown || []).map(unit => ({
      id: unit._id || 'unknown',
      name: unit._id || 'Unknown Business Unit',
      userCount: unit.userCount || 0,
      totalCost: unit.totalCost || 0,
      totalRequests: unit.totalRequests || 0,
      avgLatency: unit.avgLatency || 0
    }));

    // Calculate billing and pricing with safety checks using current plan
    const safeTotal = typeof totalUsers === 'number' ? totalUsers : 0;
    const pricePerUser = PRICING_PLANS[currentPlan]?.price || PRICING_PLANS.pro.price;
    const monthlyCost = safeTotal * pricePerUser;
    const annualCost = Math.round(monthlyCost * 12 * 0.8); // 20% discount
    const annualMonthlyCost = Math.round(annualCost / 12);

    // REFACTORED: Use refactored service results directly (already objects, not arrays)
    const totalCostAnalysis = costAnalysis || { totalCost: 0, totalRequests: 0, averageCostPerRequest: 0 };
    const currentMonth = currentMonthStats || { totalRequests: 0, totalCost: 0 };

    // FIXED: Response structure to match frontend expectations
    res.json({
      success: true,
      data: {
        currentPlan,
        totalUsers: safeTotal,
        billingPeriod,
        nextBilling: nextBilling.toISOString().split('T')[0],
        businessUnits,

        // FIXED: Added overview object that frontend expects
        overview: {
          nextBillingDate: nextBilling.toISOString().split('T')[0],
          billingPeriod: billingPeriod,
          autoRenewal: true,
          paymentMethod: {
            brand: 'Visa',
            last4: '4242'
          }
        },

        // FIXED: Added billing object that frontend expects
        billing: {
          currentMonthRequests: currentMonth.totalRequests || 0,
          currentMonthCost: currentMonth.totalCost || 0
        },

        pricing: {
          pricePerUser,
          monthlyCost,
          annualCost,
          annualMonthlyCost,
          availablePlans: Object.keys(PRICING_PLANS).map(key => ({
            id: key,
            name: PRICING_PLANS[key].name || key.charAt(0).toUpperCase() + key.slice(1),
            price: PRICING_PLANS[key].price,
            features: PRICING_PLANS[key].features,
            popular: PRICING_PLANS[key].popular || false
          }))
        },
        costs: {
          totalSpend: totalCostAnalysis.totalCost || 0,
          averageCostPerRequest: totalCostAnalysis.averageCostPerRequest || 0,
          monthlyTrend: 0 // Placeholder for future implementation
        },

        // FIXED: Added monthlyTrend array that Budget tab expects
        usage: {
          totalRequests: totalCostAnalysis.totalRequests || 0,
          modelBreakdown: Array.isArray(usageStats) ? usageStats : [],
          monthlyTrend: Array.isArray(monthlyTrend) ? monthlyTrend : []
        },

        // FIXED: Added invoices array that Billing tab expects
        invoices: [
          {
            id: `INV-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
            date: new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0],
            amount: monthlyCost,
            status: 'paid'
          },
          {
            id: `INV-${now.getFullYear()}-${String(now.getMonth()).padStart(2, '0')}`,
            date: new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split('T')[0],
            amount: monthlyCost,
            status: 'paid'
          },
          {
            id: `INV-${now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()}-${String(now.getMonth() === 0 ? 12 : now.getMonth() - 1).padStart(2, '0')}`,
            date: new Date(now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear(), now.getMonth() - 2, 1).toISOString().split('T')[0],
            amount: monthlyCost,
            status: 'paid'
          }
        ]
      }
    });
}));

// GET /api/Enterprise/admin/subscription/invoices - List all invoices
router.get('/subscription/invoices', asyncHandler(async (req, res) => {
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
        description: 'Company LibreChat Subscription - January 2024',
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
        description: 'Company LibreChat Subscription - December 2023',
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
        description: 'Company LibreChat Subscription - November 2023',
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
}));

// GET /api/Enterprise/admin/subscription/invoices/:invoiceId/download - Download invoice as Excel
router.get('/subscription/invoices/:invoiceId/download', asyncHandler(async (req, res) => {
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
        description: 'Company LibreChat Subscription - January 2024',
        period: 'January 2024',
        customer: {
          name: 'Company Name',
          address: '123 Company Ave',
          city: 'Company City',
          email: 'billing@Company.edu',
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
        description: 'Company LibreChat Subscription - December 2023',
        period: 'December 2023',
        customer: {
          name: 'Company Name',
          address: '123 Company Ave',
          city: 'Company City',
          email: 'billing@Company.edu',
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
        description: 'Company LibreChat Subscription - November 2023',
        period: 'November 2023',
        customer: {
          name: 'Company Name',
          address: '123 Company Ave',
          city: 'Company City',
          email: 'billing@Company.edu',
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
}));

// POST /api/Enterprise/admin/subscription/change-plan - Change pricing plan
router.post('/subscription/change-plan', asyncHandler(async (req, res) => {
  const { planId, billingPeriod = 'monthly' } = req.body;
  
  // Validate plan ID
  const VALID_PLANS = ['basic', 'pro', 'enterprise'];
  if (!VALID_PLANS.includes(planId)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid plan ID. Must be one of: basic, pro, enterprise'
    });
  }
  
  // Validate billing period
  const VALID_PERIODS = ['monthly', 'annual'];
  if (!VALID_PERIODS.includes(billingPeriod)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid billing period. Must be monthly or annual'
    });
  }
  
  // Get or create Company settings
  const CompanySettings = require('../../models/company/CompanySettings');
  let settings = await CompanySettings.findOne({});
  
  if (!settings) {
    settings = new CompanySettings({
      subscription: {
        currentPlan: planId,
        billingPeriod: billingPeriod,
        planChangedAt: new Date()
      }
    });
  } else {
    if (!settings.subscription) {
      settings.subscription = {};
    }
    settings.subscription.currentPlan = planId;
    settings.subscription.billingPeriod = billingPeriod;
    settings.subscription.planChangedAt = new Date();
  }
  
  await settings.save();
  
  // Log the plan change for audit purposes
  const CompanyAudit = require('../../models/company/CompanyAudit');
  await CompanyAudit.logEvent({
    action: 'subscription_plan_changed',
    resource: 'Subscription',
    result: 'success',
    userEmail: req.user?.email || 'Unknown Admin',
    userRole: 'admin',
    details: `Changed subscription plan to ${planId} (${billingPeriod} billing)`,
    riskLevel: 'medium',
    metadata: {
      newPlan: planId,
      newBillingPeriod: billingPeriod
    }
  });
  
  res.json({
    success: true,
    message: `Successfully changed to ${planId} plan with ${billingPeriod} billing`,
    data: {
      currentPlan: planId,
      billingPeriod: billingPeriod,
      changedAt: settings.subscription.planChangedAt
    }
  });
}));

module.exports = router;

