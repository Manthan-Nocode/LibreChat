const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher, logRoleInfo } = require('../../server/middleware/roles/university');
const { 
  UniversityUsage, 
  UniversityQuota, 
  UniversityBudget,
  UniversityHelpers 
} = require('../../models/university');
const { User } = require('../../db/models');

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

// GET /api/university/admin/users/export - Export users data
router.get('/users/export', async (req, res) => {
  try {
    const { format = 'excel', section = 'university' } = req.query;

    // Get users with their analytics data
    const users = await User.find().select('-password -refreshToken').lean();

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

    if (format === 'excel') {
      // Create Excel workbook with proper formatting
      const ExcelJS = require('exceljs');
      const workbook = new ExcelJS.Workbook();

      // Create main users sheet
      const usersSheet = workbook.addWorksheet('Users');

      // Define header row with proper styling
      const headers = [
        { header: 'User ID', key: 'id', width: 15 },
        { header: 'Name', key: 'name', width: 20 },
        { header: 'Email', key: 'email', width: 30 },
        { header: 'Role', key: 'role', width: 15 },
        { header: 'Department', key: 'department', width: 20 },
        { header: 'Status', key: 'status', width: 12 },
        { header: 'Email Verified', key: 'emailVerified', width: 15 },
        { header: 'Monthly Budget ($)', key: 'monthlyBudget', width: 18 },
        { header: 'Daily Token Limit', key: 'dailyTokenLimit', width: 18 },
        { header: 'Current Spent ($)', key: 'currentSpent', width: 18 },
        { header: 'Budget Usage (%)', key: 'budgetUsage', width: 15 },
        { header: 'Tokens Used', key: 'tokensUsed', width: 15 },
        { header: 'Total Requests', key: 'totalRequests', width: 15 },
        { header: 'Total Cost ($)', key: 'totalCost', width: 15 },
        { header: 'Last Active', key: 'lastActive', width: 20 },
        { header: 'Account Created', key: 'createdAt', width: 20 },
        { header: 'Provider', key: 'provider', width: 12 }
      ];

      usersSheet.columns = headers;

      // Style the header row
      const headerRow = usersSheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E86C1' } };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
      headerRow.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };

      // Add user data rows
      users.forEach(user => {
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
          dailyTokenLimit: user.role === 'admin' ? 100000 : user.role === 'faculty' ? 50000 : 10000
        };

        const monthlyBudget = quota?.monthlyQuotas?.premium?.allocated || defaultQuotas.monthlyBudget;
        const currentSpent = usage.totalCost;
        const budgetUsage = monthlyBudget > 0 ? ((currentSpent / monthlyBudget) * 100).toFixed(1) : '0';

        const row = usersSheet.addRow({
          id: user._id.toString(),
          name: user.name || '',
          email: user.email || '',
          role: user.role || 'user',
          department: user.department || 'Unassigned',
          status: user.isEnabled !== false ? 'Active' : 'Inactive',
          emailVerified: user.emailVerified ? 'Yes' : 'No',
          monthlyBudget: monthlyBudget,
          dailyTokenLimit: quota?.dailyLimits?.tokens?.allocated || defaultQuotas.dailyTokenLimit,
          currentSpent: currentSpent,
          budgetUsage: budgetUsage,
          tokensUsed: usage.totalTokens,
          totalRequests: usage.totalRequests,
          totalCost: usage.totalCost,
          lastActive: usage.lastActivity ? new Date(usage.lastActivity).toLocaleDateString() : 'Never',
          createdAt: user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '',
          provider: user.provider || 'local'
        });

        // Style data rows
        row.font = { size: 11 };
        row.alignment = { vertical: 'middle' };
        row.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };

        // Add conditional formatting for budget usage
        const usageCell = row.getCell('budgetUsage');
        const usageValue = parseFloat(usageCell.value);
        if (usageValue > 100) {
          usageCell.font = { color: { argb: 'FFFF0000' }, bold: true };
        } else if (usageValue > 80) {
          usageCell.font = { color: { argb: 'FFFFA500' } };
        }
      });

      // Create summary sheet
      const summarySheet = workbook.addWorksheet('Summary');

      const summaryHeaders = [
        { header: 'Metric', key: 'metric', width: 20 },
        { header: 'Value', key: 'value', width: 15 },
        { header: 'Description', key: 'description', width: 40 }
      ];

      summarySheet.columns = summaryHeaders;

      // Style summary header
      const summaryHeaderRow = summarySheet.getRow(1);
      summaryHeaderRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      summaryHeaderRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF27AE60' } };
      summaryHeaderRow.alignment = { vertical: 'middle', horizontal: 'center' };

      // Calculate summary statistics
      const totalUsers = users.length;
      const activeUsers = users.filter(u => u.isEnabled !== false).length;
      const facultyUsers = users.filter(u => u.role === 'faculty').length;
      const studentUsers = users.filter(u => u.role === 'student').length;
      const adminUsers = users.filter(u => u.role === 'admin').length;
      const totalSpent = usageStats.reduce((sum, u) => sum + u.totalCost, 0);
      const totalRequests = usageStats.reduce((sum, u) => sum + u.totalRequests, 0);
      const totalTokens = usageStats.reduce((sum, u) => sum + u.totalTokens, 0);

      const summaryData = [
        { metric: 'Total Users', value: totalUsers, description: 'Total number of registered users' },
        { metric: 'Active Users', value: activeUsers, description: 'Users with active accounts' },
        { metric: 'Administrators', value: adminUsers, description: 'Users with admin privileges' },
        { metric: 'Faculty Members', value: facultyUsers, description: 'Faculty and staff users' },
        { metric: 'Students', value: studentUsers, description: 'Student users' },
        { metric: 'Total Spent ($)', value: totalSpent.toFixed(2), description: 'Total amount spent across all users' },
        { metric: 'Total Requests', value: totalRequests, description: 'Total API requests made' },
        { metric: 'Total Tokens Used', value: totalTokens.toLocaleString(), description: 'Total tokens consumed' }
      ];

      summaryData.forEach(data => {
        const row = summarySheet.addRow(data);
        row.font = { size: 11 };
        row.alignment = { vertical: 'middle' };
      });

      // Generate filename with date and section name
      const today = new Date();
      const dateStr = today.toISOString().split('T')[0];
      const sectionName = section.charAt(0).toUpperCase() + section.slice(1);
      const filename = `${sectionName}_Users_Export_${dateStr}.xlsx`;

      // Set response headers for Excel download
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

      // Send Excel file
      await workbook.xlsx.write(res);
      res.end();

    } else {
      // Fallback to CSV format
      const csvHeader = [
        'Name', 'Email', 'Role', 'Department', 'Status', 'Monthly Budget ($)',
        'Daily Token Limit', 'Current Spent ($)', 'Tokens Used', 'Total Requests',
        'Total Cost ($)', 'Last Active', 'Account Created'
      ].join(',') + '\n';

      const csvRows = users.map(user => {
        const usage = usageStats.find(u => u._id.toString() === user._id.toString()) || {
          totalCost: 0, totalTokens: 0, totalRequests: 0, lastActivity: null
        };
        const quota = quotas.find(q => q.userId.toString() === user._id.toString());

        return [
          `"${user.name || ''}"`,
          `"${user.email || ''}"`,
          `"${user.role || 'user'}"`,
          `"${user.department || 'Unassigned'}"`,
          `"${user.isEnabled !== false ? 'Active' : 'Inactive'}"`,
          `"${quota?.monthlyQuotas?.premium?.allocated || (user.role === 'admin' ? 500 : user.role === 'faculty' ? 100 : 25)}"`,
          `"${quota?.dailyLimits?.tokens?.allocated || (user.role === 'admin' ? 100000 : user.role === 'faculty' ? 50000 : 10000)}"`,
          `"${usage.totalCost}"`,
          `"${usage.totalTokens}"`,
          `"${usage.totalRequests}"`,
          `"${usage.totalCost}"`,
          `"${usage.lastActivity ? new Date(usage.lastActivity).toISOString().split('T')[0] : 'Never'}"`,
          `"${user.createdAt ? new Date(user.createdAt).toISOString().split('T')[0] : ''}"`
        ].join(',');
      }).join('\n');

      const csvContent = csvHeader + csvRows;

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=${section}_users_export_${new Date().toISOString().split('T')[0]}.csv`);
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

// GET /api/university/admin/compliance - Compliance and audit data
router.get('/compliance', async (req, res) => {
  try {
    // Mock compliance data for now - would connect to real audit system
    const complianceData = {
      summary: {
        totalAuditLogs: 1247,
        activeViolations: 3,
        complianceScore: 94,
        lastAuditDate: new Date().toISOString()
      },
      auditLogs: [
        {
          id: '1',
          timestamp: new Date().toISOString(),
          user: 'manthantiwari@zohomail.in',
          action: 'User Role Updated',
          resource: 'User Management',
          result: 'success',
          ipAddress: '::1',
          userAgent: 'Mozilla/5.0...',
          details: 'Successfully updated user role from student to faculty'
        },
        {
          id: '2', 
          timestamp: new Date(Date.now() - 3600000).toISOString(),
          user: 'john.doe@extensionlabs.edu',
          action: 'Budget Quota Exceeded',
          resource: 'Budget Management',
          result: 'warning',
          ipAddress: '192.168.1.100',
          userAgent: 'Mozilla/5.0...',
          details: 'User exceeded daily token limit'
        }
      ],
      violations: [
        {
          id: '1',
          timestamp: new Date().toISOString(),
          user: 'student1@extensionlabs.edu',
          department: 'Computer Science',
          violation: 'Quota Exceeded',
          severity: 'medium',
          status: 'investigating',
          description: 'User exceeded monthly budget allocation by 15%'
        }
      ],
      policies: [
        {
          id: '1',
          name: 'Data Usage Policy',
          status: 'active',
          lastUpdated: new Date().toISOString()
        },
        {
          id: '2',
          name: 'Model Access Controls',
          status: 'active', 
          lastUpdated: new Date(Date.now() - 86400000).toISOString()
        }
      ]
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

module.exports = router;