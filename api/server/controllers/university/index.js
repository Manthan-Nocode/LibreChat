const { User } = require('~/db/models');
const { UniversityUsage, UniversityQuota, UniversityBudget, UniversityHelpers } = require('~/models/university');
const logger = require('~/config/winston');

// Helper function to get user's department
const getUserDepartment = (user) => {
  return user.department || UniversityHelpers.getDepartmentFromEmail(user.email);
};

// Dashboard/Overview data
const getDashboardData = async (req, res) => {
  try {
    const { timeframe = '24h' } = req.query;
    
    // Calculate date range
    const endDate = new Date();
    const startDate = new Date();
    
    switch (timeframe) {
      case '24h':
        startDate.setHours(startDate.getHours() - 24);
        break;
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      default:
        startDate.setHours(startDate.getHours() - 24);
    }

    // Get total users and active users
    const totalUsers = await User.countDocuments();
    const activeUsers = await UniversityUsage.distinct('userId', {
      requestTime: { $gte: startDate }
    }).then(users => users.length);

    // Get usage statistics
    const usageStats = await UniversityUsage.aggregate([
      {
        $match: {
          requestTime: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          totalCost: { $sum: '$cost.total' },
          totalTokens: { $sum: '$tokensUsed.total' },
          avgLatency: { $avg: '$responseTime' },
          errorCount: { $sum: { $cond: [{ $eq: ['$success', false] }, 1, 0] } }
        }
      }
    ]);

    const stats = usageStats[0] || {
      totalRequests: 0,
      totalCost: 0,
      totalTokens: 0,
      avgLatency: 0,
      errorCount: 0
    };

    // Calculate premium usage percentage
    const premiumUsage = await UniversityUsage.aggregate([
      {
        $match: {
          requestTime: { $gte: startDate, $lte: endDate },
          modelTier: 'premium'
        }
      },
      {
        $group: {
          _id: null,
          premiumCost: { $sum: '$cost.total' }
        }
      }
    ]);

    const premiumUsagePercentage = stats.totalCost > 0 
      ? ((premiumUsage[0]?.premiumCost || 0) / stats.totalCost) * 100 
      : 0;

    const errorRate = stats.totalRequests > 0 ? stats.errorCount / stats.totalRequests : 0;

    const overview = {
      totalUsers,
      activeUsers,
      totalRequests: stats.totalRequests,
      totalCost: stats.totalCost,
      totalTokens: stats.totalTokens,
      averageLatency: Math.round(stats.avgLatency || 0),
      errorRate: errorRate,
      premiumUsagePercentage
    };

    res.json({
      success: true,
      data: { overview }
    });

  } catch (error) {
    logger.error('Error fetching dashboard data:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard data',
      error: error.message
    });
  }
};

// Users data with detailed information
const getUsersData = async (req, res) => {
  try {
    const { page = 1, limit = 50, search = '', department = '', role = '', status = '' } = req.query;
    
    // Build query
    const query = {};
    
    if (search) {
      query.$or = [
        { name: new RegExp(search, 'i') },
        { email: new RegExp(search, 'i') },
        { username: new RegExp(search, 'i') }
      ];
    }
    
    if (department) {
      query.department = department;
    }
    
    if (role) {
      query.role = role;
    }

    if (status) {
      if (status === 'active') {
        query.isEnabled = true;
      } else if (status === 'inactive') {
        query.isEnabled = false;
      }
    }

    // Get users with pagination
    const users = await User.find(query)
      .select('-password -refreshToken')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .lean();

    const totalUsers = await User.countDocuments(query);

    // Enhance users with quota and usage data
    const enhancedUsers = await Promise.all(users.map(async (user) => {
      // Get user quota
      const quota = await UniversityQuota.findOne({ userId: user._id });
      
      // Get user statistics from last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      
      const userStats = await UniversityUsage.aggregate([
        {
          $match: {
            userId: user._id,
            requestTime: { $gte: thirtyDaysAgo }
          }
        },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: 1 },
            totalCost: { $sum: '$cost.total' },
            tokensUsed: { $sum: '$tokensUsed.total' },
            lastActive: { $max: '$requestTime' },
            avgLatency: { $avg: '$responseTime' }
          }
        }
      ]);

      const stats = userStats[0] || {
        totalRequests: 0,
        totalCost: 0,
        tokensUsed: 0,
        lastActive: user.lastLoginAt || user.createdAt,
        avgLatency: 0
      };

      const department = getUserDepartment(user);
      const mappedRole = UniversityHelpers.mapUserRole(user.role || 'user');

      return {
        _id: user._id,
        name: user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username,
        email: user.email,
        role: mappedRole,
        department: department,
        status: user.isEnabled ? 'active' : 'inactive',
        quota: quota ? {
          monthlyBudget: quota.monthlyQuotas.premium.allocated + (quota.monthlyQuotas.tokens.allocated * 0.00002),
          dailyTokenLimit: quota.dailyLimits.tokens.allocated,
          currentSpent: quota.monthlyQuotas.premium.used + (quota.monthlyQuotas.tokens.used * 0.00002),
          tokensUsed: quota.monthlyQuotas.tokens.used
        } : {
          monthlyBudget: 0,
          dailyTokenLimit: 0,
          currentSpent: 0,
          tokensUsed: 0
        },
        stats: {
          totalRequests: stats.totalRequests,
          totalCost: stats.totalCost,
          averageLatency: Math.round(stats.avgLatency || 0),
          lastActive: stats.lastActive
        },
        createdAt: user.createdAt
      };
    }));

    res.json({
      success: true,
      data: {
        users: enhancedUsers,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: totalUsers,
          pages: Math.ceil(totalUsers / limit)
        }
      }
    });

  } catch (error) {
    logger.error('Error fetching users data:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch users data',
      error: error.message
    });
  }
};

// Analytics data
const getAnalyticsData = async (req, res) => {
  try {
    const { period = '7d' } = req.query;
    
    // Calculate date range
    const endDate = new Date();
    const startDate = new Date();
    
    switch (period) {
      case '1d':
        startDate.setDate(startDate.getDate() - 1);
        break;
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      case '90d':
        startDate.setDate(startDate.getDate() - 90);
        break;
      default:
        startDate.setDate(startDate.getDate() - 7);
    }

    // Usage metrics
    const usageMetrics = await UniversityUsage.aggregate([
      {
        $match: {
          requestTime: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          totalUsers: { $addToSet: '$userId' },
          avgSessionTime: { $avg: '$responseTime' }
        }
      }
    ]);

    const usage = usageMetrics[0] || {};
    
    // Cost analysis by department
    const costAnalysis = await UniversityUsage.aggregate([
      {
        $match: {
          requestTime: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: '$department',
          totalSpend: { $sum: '$cost.total' },
          requestCount: { $sum: 1 }
        }
      },
      {
        $sort: { totalSpend: -1 }
      },
      {
        $limit: 10
      }
    ]);

    // Performance metrics
    const performanceMetrics = await UniversityUsage.aggregate([
      {
        $match: {
          requestTime: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: null,
          avgLatency: { $avg: '$responseTime' },
          successCount: { $sum: { $cond: ['$success', 1, 0] } },
          errorCount: { $sum: { $cond: ['$success', 0, 1] } },
          totalRequests: { $sum: 1 }
        }
      }
    ]);

    const performance = performanceMetrics[0] || {};
    const successRate = performance.totalRequests > 0 
      ? (performance.successCount / performance.totalRequests) * 100 
      : 100;
    const errorRate = 100 - successRate;

    // Time series data for charts
    const timeSeriesData = await UniversityUsage.aggregate([
      {
        $match: {
          requestTime: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$requestTime' } }
          },
          requests: { $sum: 1 },
          users: { $addToSet: '$userId' },
          cost: { $sum: '$cost.total' }
        }
      },
      {
        $project: {
          date: '$_id.date',
          requests: 1,
          users: { $size: '$users' },
          cost: 1,
          _id: 0
        }
      },
      {
        $sort: { date: 1 }
      }
    ]);

    res.json({
      success: true,
      data: {
        usageMetrics: {
          totalRequests: usage.totalRequests || 0,
          totalUsers: usage.totalUsers ? usage.totalUsers.length : 0,
          averageSessionTime: Math.round(usage.avgSessionTime || 0) / 1000, // Convert to seconds
          peakHours: ['10:00-11:00', '14:00-15:00', '19:00-20:00'] // This could be calculated from actual data
        },
        costAnalysis: {
          totalSpend: costAnalysis.reduce((sum, dept) => sum + dept.totalSpend, 0),
          averageCostPerRequest: usage.totalRequests > 0 
            ? costAnalysis.reduce((sum, dept) => sum + dept.totalSpend, 0) / usage.totalRequests 
            : 0,
          monthlyTrend: 12.3, // This would need historical comparison
          topSpendingDepartments: costAnalysis.map(dept => ({
            name: dept._id || 'Unknown',
            amount: dept.totalSpend
          }))
        },
        performanceMetrics: {
          averageLatency: Math.round(performance.avgLatency || 0),
          successRate: Math.round(successRate * 100) / 100,
          errorRate: Math.round(errorRate * 100) / 100,
          uptime: 99.95 // This would come from monitoring systems
        },
        timeSeriesData
      }
    });

  } catch (error) {
    logger.error('Error fetching analytics data:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch analytics data',
      error: error.message
    });
  }
};

// Update user data (role, quota, etc.)
const updateUserData = async (req, res) => {
  try {
    const { userId } = req.params;
    const { 
      role, 
      department, 
      status, 
      monthlyBudget, 
      dailyTokenLimit,
      premiumQuota,
      tokenQuota,
      unlimitedAccess 
    } = req.body;

    // Update user basic info
    const updateData = {};
    if (role) updateData.role = role;
    if (department) updateData.department = department;
    if (status !== undefined) updateData.isEnabled = status === 'active';

    const user = await User.findByIdAndUpdate(userId, updateData, { new: true });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Update or create quota
    let quota = await UniversityQuota.findOne({ userId });
    
    if (!quota) {
      const userDepartment = department || getUserDepartment(user);
      const mappedRole = UniversityHelpers.mapUserRole(role || user.role);
      quota = await UniversityHelpers.initializeUserQuota(userId, mappedRole, userDepartment);
    }

    // Update quota values if provided
    if (monthlyBudget !== undefined) {
      quota.monthlyQuotas.premium.allocated = monthlyBudget;
    }
    if (dailyTokenLimit !== undefined) {
      quota.dailyLimits.tokens.allocated = dailyTokenLimit;
    }
    if (premiumQuota !== undefined) {
      quota.overrides.customPremiumQuota = premiumQuota;
    }
    if (tokenQuota !== undefined) {
      quota.overrides.customTokenQuota = tokenQuota;
    }
    if (unlimitedAccess !== undefined) {
      quota.overrides.unlimitedAccess = unlimitedAccess;
    }

    await quota.save();

    res.json({
      success: true,
      message: 'User updated successfully',
      data: { user, quota }
    });

  } catch (error) {
    logger.error('Error updating user:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update user',
      error: error.message
    });
  }
};

// Placeholder functions for other endpoints
const getBudgetsData = async (req, res) => {
  // Implementation similar to above patterns
  res.json({ success: true, data: { message: 'Budgets data endpoint - implementation needed' } });
};

const getReportsData = async (req, res) => {
  // Implementation for reports
  res.json({ success: true, data: { message: 'Reports data endpoint - implementation needed' } });
};

const getComplianceData = async (req, res) => {
  // Implementation for compliance/audit logs
  res.json({ success: true, data: { message: 'Compliance data endpoint - implementation needed' } });
};

const getSettingsData = async (req, res) => {
  // Implementation for system settings
  res.json({ success: true, data: { message: 'Settings data endpoint - implementation needed' } });
};

const updateBudgetData = async (req, res) => {
  res.json({ success: true, message: 'Budget update endpoint - implementation needed' });
};

const updateSettingsData = async (req, res) => {
  res.json({ success: true, message: 'Settings update endpoint - implementation needed' });
};

const createReport = async (req, res) => {
  res.json({ success: true, message: 'Create report endpoint - implementation needed' });
};

const deleteUser = async (req, res) => {
  res.json({ success: true, message: 'Delete user endpoint - implementation needed' });
};

const toggleUserStatus = async (req, res) => {
  res.json({ success: true, message: 'Toggle user status endpoint - implementation needed' });
};

const bulkUpdateUsers = async (req, res) => {
  res.json({ success: true, message: 'Bulk update users endpoint - implementation needed' });
};

module.exports = {
  getDashboardData,
  getUsersData,
  getAnalyticsData,
  getBudgetsData,
  getReportsData,
  getComplianceData,
  getSettingsData,
  updateUserData,
  updateBudgetData,
  updateSettingsData,
  createReport,
  deleteUser,
  toggleUserStatus,
  bulkUpdateUsers
};