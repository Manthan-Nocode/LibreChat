const { User } = require('~/models');
const { CompanyUsage, CompanyQuota, CompanyBudget, CompanyHelpers } = require('~/models/company');
const logger = require('~/config/winston');
const { sanitizeError } = require('~/server/utils/sanitizeError');

// Import refactored analytics services
const { getDashboardOverview } = require('~/services/companyMetrics');
const {
  getRealTimeMetrics,
  getModelUsageBreakdown,
  getBusinessUnitBreakdown,
  getCostBreakdown,
  getCostSummary,
  getTimeSeriesData,
  getMonthlyTrend,
  getUserAnalytics,
  getUsageAnalytics,
  getModelPerformance,
  getUserActivityByDate,
  getUserModelUsage,
  getReportData,
  getCurrentPeriodSummary
} = require('~/services/analyticsAggregations');

/**
 * IMPORTANT: REQUIRED DATABASE INDEXES FOR PRODUCTION
 *
 * The following indexes MUST be created for optimal performance:
 *
 * UniversityAudit collection:
 *   - { createdAt: -1 } - For time-based queries and cleanup
 *   - { userId: 1, createdAt: -1 } - For user-specific audit logs
 *   - { action: 1, createdAt: -1 } - For filtering by action type
 *   - { riskLevel: 1, createdAt: -1 } - For security incident queries
 *   - { result: 1, createdAt: -1 } - For filtering failures/errors
 *
 * User collection:
 *   - { isEnabled: 1 } - For filtering active users
 *   - { deletedAt: 1 } - For soft delete queries
 *   - { businessUnit: 1 } - For business unit-based queries
 *
 * UniversityReport collection:
 *   - { type: 1, createdAt: -1 } - For report filtering
 *   - { status: 1 } - For active report queries
 *
 * UniversityBudget collection:
 *   - { businessUnit: 1 } - Unique index for business unit lookup
 *
 * NOTE: Some indexes may already exist in the model schemas (UniversityAudit.js).
 * Verify existence before creating to avoid duplicates.
 */

/**
 * Escapes special regex characters to prevent ReDoS attacks
 * @param {string} str - String to escape
 * @returns {string} - Escaped string safe for use in RegExp
 */
const escapeRegex = (str) => {
  if (!str || typeof str !== 'string') {
    return '';
  }
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

// Helper function to get user's business unit
const getUserBusinessUnit = (user) => {
  return user.businessUnit || CompanyHelpers.getBusinessUnitFromEmail(user.email);
};

/**
 * Helper function to format settings data for API responses
 * Eliminates code duplication between getSettingsData and updateSettingsData
 * @param {Object} settings - Settings document from database
 * @returns {Object} Formatted settings matching frontend expectations
 */
const formatSettingsResponse = (settings) => {
  return {
    general: {
      organizationName: settings.general?.organizationName || '',
      domain: settings.general?.domain || '',
      timezone: settings.general?.timezone || 'America/New_York',
      language: settings.general?.language || 'en',
      sessionTimeout: settings.general?.sessionTimeout || 30
    },
    budget: {
      defaultMonthlyLimit: settings.budget?.defaultMonthlyLimit || 0,
      defaultDailyLimit: settings.budget?.defaultDailyLimit || 0,
      alertThreshold: settings.budget?.alertThreshold || 80,
      autoRenewal: settings.budget?.autoRenewal || false,
      costPerToken: settings.budget?.costPerToken || 0.001
    },
    access: {
      allowRegistration: settings.access?.allowRegistration || false,
      requireApproval: settings.access?.requireApproval || false,
      defaultRole: settings.access?.defaultRole || 'student',
      maxUsersPerDepartment: settings.access?.maxUsersPerDepartment || 1000,
      passwordPolicy: {
        minLength: settings.access?.passwordPolicy?.minLength || 8,
        requireSpecialChar: settings.access?.passwordPolicy?.requireSpecialChar || false,
        requireNumbers: settings.access?.passwordPolicy?.requireNumbers || false,
        expiryDays: settings.access?.passwordPolicy?.expiryDays || 90
      }
    },
    notifications: {
      emailAlerts: settings.notifications?.emailAlerts || false,
      budgetAlerts: settings.notifications?.budgetAlerts || false,
      securityAlerts: settings.notifications?.securityAlerts || false,
      usageReports: settings.notifications?.usageReports || false,
      reportFrequency: settings.notifications?.reportFrequency || 'weekly',
      adminEmails: settings.notifications?.adminEmails || []
    },
    api: {
      rateLimit: settings.api?.rateLimit || 100,
      maxTokensPerRequest: settings.api?.maxTokensPerRequest || 4000,
      enableAPIKeys: settings.api?.enableAPIKeys || false,
      logRetentionDays: settings.api?.logRetentionDays || 90
    },
    security: {
      enableTwoFactor: settings.security?.enableTwoFactor || false,
      sessionExpiry: settings.security?.sessionExpiry || 3600,
      maxLoginAttempts: settings.security?.maxLoginAttempts || 5,
      ipWhitelist: settings.security?.ipWhitelist || [],
      auditLogLevel: settings.security?.auditLogLevel || 'standard'
    }
  };
};

// Dashboard/Overview data
const getDashboardData = async (req, res) => {
  try {
    const { timeframe = '24h' } = req.query;
    
    // Get total users and active users count
    const totalUsers = await User.countDocuments();
    
    // Calculate start date for active users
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
      case 'all':
        startDate.setFullYear(2000);
        break;
      default:
        startDate.setHours(startDate.getHours() - 24);
    }
    
    const activeUsers = await CompanyUsage.distinct('userId', {
      requestTime: { $gte: startDate }
    }).then(users => users.length);

    // ✅ REFACTORED: Use getDashboardOverview service function
    const dashboardData = await getDashboardOverview(timeframe, totalUsers, activeUsers);

    res.json({
      success: true,
      data: dashboardData
    });

  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'getDashboardData' });
    res.status(sanitized.status).json(sanitized);
  }
};

// Users data with detailed information
const getUsersData = async (req, res) => {
  try {
    const { page = 1, limit = 50, search = '', businessUnit = '', role = '', status = '' } = req.query;

    // Build query
    const query = {};

    if (search) {
      const sanitizedSearch = escapeRegex(search);
      query.$or = [
        { name: new RegExp(sanitizedSearch, 'i') },
        { email: new RegExp(sanitizedSearch, 'i') },
        { username: new RegExp(sanitizedSearch, 'i') },
      ];
    }

    if (businessUnit) {
      query.businessUnit = businessUnit;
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
      const quota = await CompanyQuota.findOne({ userId: user._id });
      
      // ✅ REFACTORED: Get user statistics using service function
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      
      const userStats = await getUserAnalytics(user._id.toString(), thirtyDaysAgo);

      const stats = {
        totalRequests: userStats.totalRequests || 0,
        totalCost: userStats.totalCost || 0,
        tokensUsed: userStats.totalTokens || 0,
        lastActive: userStats.lastActive || user.lastLoginAt || user.createdAt,
        avgLatency: userStats.avgLatency || 0
      };

      const businessUnit = getUserBusinessUnit(user);
      const mappedRole = CompanyHelpers.mapUserRole(user.role || 'user');

      return {
        _id: user._id,
        name: user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username,
        email: user.email,
        role: mappedRole,
        businessUnit: businessUnit,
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
    const sanitized = sanitizeError(error, req, { operation: 'getUsersData' });
    res.status(sanitized.status).json(sanitized);
  }
};

// Analytics data
const getAnalyticsData = async (req, res) => {
  try {
    const { period = '7d' } = req.query;
    
    // Get total and active user counts
    const totalUsers = await User.countDocuments();
    
    // Calculate start date for active users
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
      case 'all':
        startDate.setFullYear(2000);
        break;
      default:
        startDate.setDate(startDate.getDate() - 7);
    }
    
    const activeUsers = await CompanyUsage.distinct('userId', {
      requestTime: { $gte: startDate }
    }).then(users => users.length);

    // ✅ REFACTORED: Use getComprehensiveAnalytics service function
    // This replaces 4 separate aggregations (usage, hourly, cost, performance, timeSeries)
    const analyticsData = await Promise.all([
      getRealTimeMetrics(startDate),
      getBusinessUnitBreakdown(startDate),
      getTimeSeriesData(startDate, '%Y-%m-%d'),
      // Get peak hours separately as it's a specialized query
      CompanyUsage.aggregate([
        {
          $match: {
            requestTime: { $gte: startDate }
          }
        },
        {
          $group: {
            _id: { $hour: '$requestTime' },
            count: { $sum: 1 }
          }
        },
        {
          $sort: { count: -1 }
        },
        {
          $limit: 3
        }
      ])
    ]);

    const [metrics, businessUnitBreakdown, timeSeriesData, hourlyData] = analyticsData;

    // Format peak hours
    const peakHours = hourlyData.map(h => {
      const hour = h._id;
      const nextHour = (hour + 1) % 24;
      return `${hour.toString().padStart(2, '0')}:00-${nextHour.toString().padStart(2, '0')}:00`;
    });

    // Calculate total spend from business units
    const totalSpend = businessUnitBreakdown.reduce((sum, dept) => sum + (dept.totalCost || 0), 0);

    res.json({
      success: true,
      data: {
        usageMetrics: {
          totalRequests: metrics.totalRequests || 0,
          totalUsers: totalUsers,
          averageSessionTime: Math.round((metrics.averageLatency || 0) / 1000), // Convert ms to seconds
          peakHours: peakHours.length > 0 ? peakHours : ['No data']
        },
        costAnalysis: {
          totalSpend: totalSpend,
          averageCostPerRequest: metrics.totalRequests > 0 
            ? totalSpend / metrics.totalRequests 
            : 0,
          monthlyTrend: 0, // Would need historical comparison
          topSpendingDepartments: businessUnitBreakdown.slice(0, 10).map(dept => ({
            name: dept._id || 'Unknown',
            amount: dept.totalCost || 0
          }))
        },
        performanceMetrics: {
          averageLatency: Math.round(metrics.averageLatency || 0),
          successRate: metrics.totalRequests > 0 
            ? Math.round(((metrics.totalRequests - metrics.errorCount) / metrics.totalRequests) * 10000) / 100
            : 100,
          errorRate: metrics.totalRequests > 0 
            ? Math.round((metrics.errorCount / metrics.totalRequests) * 10000) / 100
            : 0,
          uptime: metrics.totalRequests > 0 
            ? Math.round(((metrics.totalRequests - metrics.errorCount) / metrics.totalRequests) * 10000) / 100
            : 100
        },
        timeSeriesData: timeSeriesData.map(item => ({
          date: item.date,
          requests: item.requests,
          users: 0, // Would need separate aggregation with $addToSet
          cost: item.cost
        }))
      }
    });

  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'getAnalyticsData' });
    res.status(sanitized.status).json(sanitized);
  }
};

// Update user data (role, quota, etc.)
const updateUserData = async (req, res) => {
  try {
    const { userId } = req.params;
    const { 
      role, 
      businessUnit, 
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
    if (businessUnit) updateData.businessUnit = businessUnit;
    if (status !== undefined) updateData.isEnabled = status === 'active';

    const user = await User.findByIdAndUpdate(userId, updateData, { new: true });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Update or create quota
    let quota = await CompanyQuota.findOne({ userId });
    
    if (!quota) {
      const userDepartment = businessUnit || getUserBusinessUnit(user);
      const mappedRole = CompanyHelpers.mapUserRole(role || user.role);
      quota = await CompanyHelpers.initializeUserQuota(userId, mappedRole, userDepartment);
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
    const sanitized = sanitizeError(error, req, { operation: 'updateUserData' });
    res.status(sanitized.status).json(sanitized);
  }
};

// Budget management data
const getBudgetsData = async (req, res) => {
  try {
    const UniversitySettings = require('~/models/company/CompanySettings');

    // Get current subscription settings
    const settings = await UniversitySettings.getSettings();
    const { currentPlan, billingPeriod } = settings.subscription;

    // Get total active users (users without isEnabled field are considered active by default)
    const totalUsers = await User.countDocuments({
      $or: [
        { isEnabled: true },
        { isEnabled: { $exists: false } }
      ]
    });

    // Get plan details from pricing config
    const planPrices = {
      basic: 25,
      pro: 45,
      enterprise: 75
    };

    const pricePerUser = planPrices[currentPlan] || planPrices.pro;

    // Calculate costs
    const monthlyCost = pricePerUser * totalUsers;
    const annualCost = monthlyCost * 12;

    // Annual discount based on plan
    const annualDiscounts = {
      basic: 0.15,   // 15%
      pro: 0.20,     // 20%
      enterprise: 0.25  // 25%
    };

    const discount = annualDiscounts[currentPlan] || annualDiscounts.pro;
    const annualCostWithDiscount = annualCost * (1 - discount);
    const annualSavings = annualCost - annualCostWithDiscount;

    // Calculate actual cost based on billing period
    const currentCost = billingPeriod === 'annual' ? annualCostWithDiscount : monthlyCost;

    // Get businessUnit breakdown
    const departmentStats = await User.aggregate([
      {
        $match: {
          $or: [
            { isEnabled: true },
            { isEnabled: { $exists: false } }
          ]
        }
      },
      {
        $group: {
          _id: '$businessUnit',
          userCount: { $sum: 1 }
        }
      },
      {
        $project: {
          businessUnit: { $ifNull: ['$_id', 'Unknown'] },
          userCount: 1,
          _id: 0
        }
      },
      { $sort: { userCount: -1 } }
    ]);

    // Calculate per-businessUnit costs (top 10 departments)
    const departmentBudgets = departmentStats.slice(0, 10).map(dept => ({
      name: dept.businessUnit,
      users: dept.userCount,
      monthlyCost: pricePerUser * dept.userCount,
      annualCost: (pricePerUser * dept.userCount * 12) * (1 - discount)
    }));

    const budgetData = {
      currentPlan: currentPlan,
      billingPeriod: billingPeriod,
      pricePerUser: pricePerUser,
      totalUsers: totalUsers,
      monthlyCost: monthlyCost,
      annualCost: annualCost,
      annualSavings: annualSavings,
      annualDiscount: discount,
      currentTotalCost: currentCost,
      departmentBreakdown: departmentBudgets,
      availablePlans: [
        { id: 'basic', name: 'Basic', price: 25, discount: 0.15 },
        { id: 'pro', name: 'Pro', price: 45, discount: 0.20 },
        { id: 'enterprise', name: 'Enterprise', price: 75, discount: 0.25 }
      ]
    };

    res.json({
      success: true,
      data: budgetData
    });

  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'getBudgetsData' });
    res.status(sanitized.status).json(sanitized);
  }
};

// Subscription/Financial Management data
const getSubscriptionData = async (req, res) => {
  try {
    const UniversitySettings = require('~/models/company/CompanySettings');

    // Get current subscription settings
    const settings = await UniversitySettings.getSettings();
    const { currentPlan, billingPeriod, planChangedAt, autoRenewal, paymentMethod } = settings.subscription;

    // Get total active users (users without isEnabled field are considered active by default)
    const totalUsers = await User.countDocuments({
      $or: [
        { isEnabled: true },
        { isEnabled: { $exists: false } }
      ]
    });

    // Plan pricing
    const planPrices = {
      basic: 25,
      pro: 45,
      enterprise: 75
    };

    const annualDiscounts = {
      basic: 0.15,   // 15%
      pro: 0.20,     // 20%
      enterprise: 0.25  // 25%
    };

    const pricePerUser = planPrices[currentPlan] || planPrices.pro;
    const discount = annualDiscounts[currentPlan] || annualDiscounts.pro;

    // Calculate costs
    const monthlyCost = pricePerUser * totalUsers;
    const annualCost = monthlyCost * 12;
    const annualCostWithDiscount = annualCost * (1 - discount);
    const annualSavings = annualCost - annualCostWithDiscount;

    // ✅ REFACTORED: Get usage data using service functions
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    // Use getMonthlyTrend service for 6-month trend
    const monthlyUsage = await getMonthlyTrend(sixMonthsAgo);

    // Format monthly usage data
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const usageTrend = monthlyUsage.map(item => {
      // Parse the _id which is in YYYY-MM format
      const [year, month] = item._id.split('-');
      return {
        month: `${monthNames[parseInt(month) - 1]} ${year}`,
        cost: item.totalCost || 0,
        requests: item.totalRequests || 0,
        users: 0 // Would need separate query for unique users
      };
    });

    // ✅ REFACTORED: Use getCurrentPeriodSummary for current month
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const currentMonthStats = await getCurrentPeriodSummary(startOfMonth, endOfMonth);

    const currentMonthCost = currentMonthStats.totalCost || 0;
    const currentMonthRequests = currentMonthStats.totalRequests || 0;

    // Get user growth data
    const userGrowth = await User.aggregate([
      {
        $group: {
          _id: {
            month: { $month: '$createdAt' },
            year: { $year: '$createdAt' }
          },
          newUsers: { $sum: 1 }
        }
      },
      {
        $sort: { '_id.year': 1, '_id.month': 1 }
      },
      {
        $limit: 6
      },
      {
        $project: {
          month: '$_id.month',
          year: '$_id.year',
          users: '$newUsers',
          _id: 0
        }
      }
    ]);

    const userGrowthTrend = userGrowth.map(item => ({
      month: `${monthNames[item.month - 1]} ${item.year}`,
      users: item.users
    }));

    // Calculate next billing date
    const nextBillingDate = new Date(planChangedAt);
    if (billingPeriod === 'monthly') {
      nextBillingDate.setMonth(nextBillingDate.getMonth() + 1);
    } else {
      nextBillingDate.setFullYear(nextBillingDate.getFullYear() + 1);
    }

    // Get businessUnit breakdown
    const departmentStats = await User.aggregate([
      {
        $match: {
          $or: [
            { isEnabled: true },
            { isEnabled: { $exists: false } }
          ]
        }
      },
      {
        $group: {
          _id: '$businessUnit',
          userCount: { $sum: 1 }
        }
      },
      {
        $project: {
          businessUnit: { $ifNull: ['$_id', 'Unknown'] },
          userCount: 1,
          _id: 0
        }
      },
      { $sort: { userCount: -1 } }
    ]);

    // Format departments with id, name, userCount
    const departments = departmentStats.map((dept, index) => ({
      id: index + 1,
      name: dept.businessUnit,
      userCount: dept.userCount
    }));

    // Generate recent invoices (last 3 months)
    const invoices = [];
    for (let i = 0; i < 3; i++) {
      const invoiceDate = new Date();
      invoiceDate.setMonth(invoiceDate.getMonth() - i);
      const invoiceMonth = invoiceDate.toISOString().slice(0, 7).replace('-', '');

      invoices.push({
        id: `INV-${invoiceMonth}-${String(i + 1).padStart(3, '0')}`,
        date: invoiceDate.toISOString().split('T')[0],
        amount: monthlyCost,
        status: 'paid'
      });
    }

    const subscriptionData = {
      // Add at root level for easier access
      currentPlan: currentPlan,
      totalUsers: totalUsers,
      departments: departments,
      invoices: invoices,
      overview: {
        currentPlan: currentPlan,
        billingPeriod: billingPeriod,
        totalUsers: totalUsers,
        pricePerUser: pricePerUser,
        monthlyCost: monthlyCost,
        annualCost: billingPeriod === 'annual' ? annualCostWithDiscount : annualCost,
        nextBillingDate: nextBillingDate,
        autoRenewal: autoRenewal,
        paymentMethod: paymentMethod,
        planChangedAt: planChangedAt
      },
      billing: {
        currentMonthCost: currentMonthCost,
        currentMonthRequests: currentMonthRequests,
        projectedMonthlyCost: monthlyCost,
        annualSavings: billingPeriod === 'annual' ? annualSavings : 0,
        discount: discount
      },
      usage: {
        monthlyTrend: usageTrend,
        userGrowth: userGrowthTrend
      },
      plans: [
        {
          id: 'basic',
          name: 'Basic',
          price: 25,
          annualDiscount: 0.15,
          features: ['Basic AI Models', '100K tokens/month', 'Email Support']
        },
        {
          id: 'pro',
          name: 'Pro',
          price: 45,
          annualDiscount: 0.20,
          features: ['Advanced AI Models', '500K tokens/month', 'Priority Support', 'Custom Integrations']
        },
        {
          id: 'enterprise',
          name: 'Enterprise',
          price: 75,
          annualDiscount: 0.25,
          features: ['All AI Models', 'Unlimited tokens', '24/7 Support', 'Dedicated Account Manager', 'Custom SLA']
        }
      ]
    };

    res.json({
      success: true,
      data: subscriptionData
    });

  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'getSubscriptionData' });
    res.status(sanitized.status).json(sanitized);
  }
};

const getReportsData = async (req, res) => {
  try {
    const { type = 'all', search = '' } = req.query;
    const UniversityReport = require('~/models/company/CompanyReport');

    // Build query
    const query = {};
    if (type && type !== 'all') {
      query.type = type;
    }
    if (search) {
      query.$or = [
        { name: new RegExp(escapeRegex(search), 'i') },
        { description: new RegExp(escapeRegex(search), 'i') }
      ];
    }

    // Get reports from database
    const reports = await UniversityReport.find(query)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    // Format reports for frontend
    const formattedReports = reports.map(r => ({
      id: r._id.toString(),
      name: r.name,
      type: r.type,
      description: r.description,
      status: r.status,
      createdDate: r.createdAt.toISOString(),
      completedDate: r.completedAt ? r.completedAt.toISOString() : undefined,
      fileSize: r.fileSize,
      downloadUrl: r.downloadUrl,
      schedule: r.schedule,
      parameters: r.parameters
    }));

    res.json({
      success: true,
      data: { reports: formattedReports }
    });
  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'getReportsData' });
    res.status(sanitized.status).json(sanitized);
  }
};

const getComplianceData = async (req, res) => {
  try {
    const UniversityAudit = require('~/models/company/CompanyAudit');
    const { CompanyViolation, CompanyPolicy, CompanyReport } = require('~/models/company');

    // Get compliance summary for last 30 days
    const summary = await UniversityAudit.getComplianceSummary();

    // Get recent audit logs (last 100)
    const auditLogs = await UniversityAudit.getRecentLogs({ limit: 100 });

    // Format audit logs to match frontend expectations
    const formattedLogs = auditLogs.map(log => ({
      id: log._id.toString(),
      timestamp: log.createdAt.toISOString(),
      user: log.userId ? (log.userId.name || log.userEmail || 'Unknown User') : 'System',
      userId: log.userId?._id?.toString() || log.userEmail || 'system',
      email: log.userEmail || 'system@extensionlabs.com',
      businessUnit: log.businessUnit || 'System',
      action: log.action.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
      actionType: mapActionToType(log.action),
      resource: log.targetResource || log.resource || 'Unknown',
      result: log.result,
      ipAddress: log.ipAddress || 'N/A',
      userAgent: log.userAgent || 'N/A',
      deviceType: detectDeviceType(log.userAgent),
      location: 'Unknown', // Could integrate with IP geolocation service
      sessionId: log.sessionId || 'N/A',
      details: log.details,
      riskLevel: log.riskLevel,
      metadata: log.metadata
    }));

    // Get active violations (last 30 days with failure/error result)
    const violations = await CompanyViolation.find()
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    const formattedViolations = violations.map(v => ({
      id: v._id.toString(),
      timestamp: v.createdAt.toISOString(),
      user: v.userName || 'Unknown',
      businessUnit: v.businessUnit || 'Unknown',
      violation: v.violationType,
      severity: v.severity,
      status: v.status,
      description: v.description
    }));

    // Get available reports
    const reports = await CompanyReport.find()
      .sort({ createdAt: -1 })
      .limit(15)
      .lean();

    const formattedReports = reports.map(r => ({
      id: r._id.toString(),
      name: r.name,
      type: r.type,
      description: r.description,
      status: r.status,
      createdDate: r.createdAt.toISOString(),
      completedDate: r.completedAt ? r.completedAt.toISOString() : undefined,
      fileSize: r.fileSize,
      downloadUrl: r.downloadUrl,
      schedule: r.schedule,
      parameters: r.parameters
    }));

    // Get active policies
    const policies = await CompanyPolicy.find({ status: 'active' })
      .sort({ updatedAt: -1 })
      .lean();

    const formattedPolicies = policies.map(p => ({
      id: p._id.toString(),
      name: p.name,
      status: p.status,
      lastUpdated: p.updatedAt.toISOString()
    }));

    // Calculate user activity metrics
    const now = new Date();
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const loginEvents = await UniversityAudit.countDocuments({
      action: { $in: ['login_success', 'login_attempt'] },
      createdAt: { $gte: last24Hours }
    });

    const securityIncidents = await UniversityAudit.countDocuments({
      riskLevel: { $in: ['high', 'critical'] },
      createdAt: { $gte: last24Hours }
    });

    // Get active users count (unique users in last 24h)
    const activeUsersAgg = await UniversityAudit.aggregate([
      {
        $match: {
          createdAt: { $gte: last24Hours },
          userId: { $exists: true, $ne: null }
        }
      },
      {
        $group: {
          _id: '$userId'
        }
      },
      {
        $count: 'total'
      }
    ]);

    const activeUsers = activeUsersAgg[0]?.total || 0;

    // User activity breakdown
    const topActiveUsers = await UniversityAudit.aggregate([
      {
        $match: {
          createdAt: { $gte: last24Hours },
          userId: { $exists: true, $ne: null }
        }
      },
      {
        $group: {
          _id: '$userId',
          userEmail: { $first: '$userEmail' },
          sessionsToday: { $addToSet: '$sessionId' },
          totalActions: { $sum: 1 }
        }
      },
      {
        $sort: { totalActions: -1 }
      },
      {
        $limit: 10
      },
      {
        $project: {
          userId: '$_id',
          userName: '$userEmail',
          sessionsToday: { $size: '$sessionsToday' },
          totalActions: 1
        }
      }
    ]);

    // Activity by hour (last 24 hours)
    const activityByHour = await UniversityAudit.aggregate([
      {
        $match: {
          createdAt: { $gte: last24Hours }
        }
      },
      {
        $group: {
          _id: { $hour: '$createdAt' },
          userCount: { $addToSet: '$userId' },
          actionCount: { $sum: 1 }
        }
      },
      {
        $project: {
          hour: '$_id',
          userCount: { $size: '$userCount' },
          actionCount: 1,
          _id: 0
        }
      },
      {
        $sort: { hour: 1 }
      }
    ]);

    // Fill in missing hours with zeros
    const hourlyActivity = Array.from({ length: 24 }, (_, i) => {
      const hourData = activityByHour.find(a => a.hour === i);
      return {
        hour: i,
        userCount: hourData?.userCount || 0,
        actionCount: hourData?.actionCount || 0
      };
    });

    const complianceData = {
      summary: {
        totalAuditLogs: summary.totalAuditLogs,
        activeViolations: summary.activeViolations,
        complianceScore: summary.complianceScore,
        lastAuditDate: summary.lastAuditDate,
        totalReports: reports.length,
        activeUsers: activeUsers,
        loginEvents: loginEvents,
        securityIncidents: securityIncidents
      },
      auditLogs: formattedLogs,
      violations: formattedViolations,
      reports: formattedReports,
      policies: formattedPolicies,
      userActivity: {
        totalSessions: topActiveUsers.reduce((sum, u) => sum + u.sessionsToday, 0),
        averageSessionDuration: 45, // Could calculate from actual session data
        topActiveUsers: topActiveUsers.map(u => ({
          userId: u.userId.toString(),
          userName: u.userName || 'Unknown',
          sessionsToday: u.sessionsToday,
          totalActions: u.totalActions
        })),
        activityByHour: hourlyActivity
      }
    };

    res.json({
      success: true,
      data: complianceData
    });
  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'getComplianceData' });
    res.status(sanitized.status).json(sanitized);
  }
};

// Helper function to map audit action to frontend action type
function mapActionToType(action) {
  const mapping = {
    'login_success': 'login',
    'login_failure': 'login',
    'login_attempt': 'login',
    'logout': 'logout',
    'user_created': 'data_modification',
    'user_updated': 'data_modification',
    'user_deleted': 'data_modification',
    'budget_updated': 'settings_change',
    'system_config_changed': 'settings_change',
    'data_export': 'data_access',
    'api_request': 'api_call',
    'api_error': 'api_call'
  };
  return mapping[action] || 'navigation';
}

// Helper function to detect device type from user agent
function detectDeviceType(userAgent) {
  if (!userAgent) return 'desktop';
  const ua = userAgent.toLowerCase();
  if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) return 'mobile';
  if (ua.includes('tablet') || ua.includes('ipad')) return 'tablet';
  return 'desktop';
}

const getSettingsData = async (req, res) => {
  try {
    const UniversitySettings = require('~/models/company/CompanySettings');

    // Get current settings (creates default if doesn't exist)
    const settings = await UniversitySettings.getSettings();

    // Use helper to format response
    const settingsData = formatSettingsResponse(settings);

    res.json({
      success: true,
      data: settingsData
    });
  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'getSettingsData' });
    res.status(sanitized.status).json(sanitized);
  }
};

const updateBudgetData = async (req, res) => {
  try {
    const { departmentId } = req.params;
    const { monthlyLimit, alertThreshold } = req.body; // Validated by middleware
    const UniversityBudget = require('~/models/company/CompanyBudget');
    const UniversityAudit = require('~/models/company/CompanyAudit');

    // Additional validation for safety
    if (monthlyLimit < 0) {
      return res.status(400).json({
        success: false,
        message: 'Monthly limit cannot be negative'
      });
    }

    if (alertThreshold < 0 || alertThreshold > 1) {
      return res.status(400).json({
        success: false,
        message: 'Alert threshold must be between 0 and 1'
      });
    }

    // Update or create businessUnit budget
    const budget = await UniversityBudget.findOneAndUpdate(
      { businessUnit: departmentId },
      {
        monthlyLimit,
        alertThreshold,
        updatedAt: new Date()
      },
      { new: true, upsert: true }
    );

    // Log the budget update
    await UniversityAudit.logEvent({
      action: 'budget_updated',
      resource: 'Budget Management',
      result: 'success',
      userId: req.user.id,
      userEmail: req.user.email,
      details: `Budget for businessUnit ${departmentId} updated by ${req.user.email}`,
      metadata: {
        monthlyLimit,
        alertThreshold
      },
      riskLevel: 'low',
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    res.json({
      success: true,
      message: 'Budget updated successfully',
      data: {
        businessUnit: budget.businessUnit,
        monthlyLimit: budget.monthlyLimit,
        alertThreshold: budget.alertThreshold
      }
    });
  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'updateBudgetData' });
    res.status(sanitized.status).json(sanitized);
  }
};

const updateSettingsData = async (req, res) => {
  try {
    const UniversitySettings = require('~/models/company/CompanySettings');
    const UniversityAudit = require('~/models/company/CompanyAudit');

    // Validate req.user exists
    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        message: 'User authentication required'
      });
    }

    // Get the updates from request body (already validated by middleware)
    const updates = req.body;

    // Update settings using the model's static method
    const updatedSettings = await UniversitySettings.updateSettings(updates, req.user.id);

    // Log the settings update for audit compliance
    await UniversityAudit.logEvent({
      action: 'system_config_changed',
      resource: 'System Configuration',
      result: 'success',
      userId: req.user.id,
      userEmail: req.user.email,
      details: `System settings updated by ${req.user.email}`,
      metadata: {
        updatedFields: Object.keys(updates),
        version: updatedSettings.version
      },
      riskLevel: 'medium',
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    // Use helper to format response (eliminates duplication)
    const settingsData = formatSettingsResponse(updatedSettings);

    res.json({
      success: true,
      message: 'Settings updated successfully',
      data: settingsData
    });
  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'updateSettingsData' });
    res.status(sanitized.status).json(sanitized);
  }
};

const createReport = async (req, res) => {
  try {
    const { reportType, startDate, endDate, filters, format = 'json' } = req.body;
    const UniversityReport = require('~/models/company/CompanyReport');

    // Create report record
    const report = new UniversityReport({
      name: `${reportType.charAt(0).toUpperCase() + reportType.slice(1)} Report`,
      type: reportType,
      description: `Generated ${reportType} report for ${startDate || 'all time'}`,
      status: 'completed',
      parameters: {
        dateRange: startDate && endDate ? `${startDate} to ${endDate}` : 'All time',
        departments: filters?.departments || ['All'],
        metrics: filters?.metrics || ['all']
      },
      schedule: 'on-demand',
      createdBy: req.user.id
    });

    await report.save();

    // Log the report creation
    const UniversityAudit = require('~/models/company/CompanyAudit');
    await UniversityAudit.logEvent({
      action: 'compliance_report_generated',
      resource: 'Compliance',
      result: 'success',
      userId: req.user.id,
      userEmail: req.user.email,
      details: `${reportType} report generated by ${req.user.email}`,
      riskLevel: 'low',
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    res.json({
      success: true,
      message: 'Report generated successfully',
      data: {
        id: report._id,
        name: report.name,
        type: report.type,
        status: report.status
      }
    });
  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'createReport' });
    res.status(sanitized.status).json(sanitized);
  }
};

const deleteUser = async (req, res) => {
  try {
    const { userId } = req.params;

    // Prevent self-deletion
    if (req.user.id === userId) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete your own account'
      });
    }

    // Find user first to verify existence
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Soft delete - preserve for audit trail
    user.isEnabled = false;
    user.deletedAt = new Date();
    await user.save();

    // Log the deletion action
    const UniversityAudit = require('~/models/company/CompanyAudit');
    await UniversityAudit.logEvent({
      action: 'user_deleted',
      resource: 'User Management',
      result: 'success',
      userId: req.user.id,
      userEmail: req.user.email,
      targetUserId: userId,
      details: `User ${user.email} deleted by ${req.user.email}`,
      riskLevel: 'medium',
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    res.json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'deleteUser' });
    res.status(sanitized.status).json(sanitized);
  }
};

const toggleUserStatus = async (req, res) => {
  try {
    const { userId } = req.params;
    const { isEnabled } = req.body; // Validated by middleware

    // Prevent self-disabling
    if (req.user.id === userId && !isEnabled) {
      return res.status(400).json({
        success: false,
        message: 'Cannot disable your own account'
      });
    }

    // Update user status
    const user = await User.findByIdAndUpdate(
      userId,
      { isEnabled },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Log the status change
    const UniversityAudit = require('~/models/company/CompanyAudit');
    await UniversityAudit.logEvent({
      action: 'user_updated',
      resource: 'User Management',
      result: 'success',
      userId: req.user.id,
      userEmail: req.user.email,
      targetUserId: userId,
      details: `User ${user.email} ${isEnabled ? 'enabled' : 'disabled'} by ${req.user.email}`,
      riskLevel: 'low',
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    res.json({
      success: true,
      message: `User ${isEnabled ? 'enabled' : 'disabled'} successfully`,
      data: {
        id: user._id,
        isEnabled: user.isEnabled
      }
    });
  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'toggleUserStatus' });
    res.status(sanitized.status).json(sanitized);
  }
};

const bulkUpdateUsers = async (req, res) => {
  try {
    const { userIds, action, data } = req.body; // Validated by middleware

    // Prevent operations on self
    if (userIds.includes(req.user.id)) {
      return res.status(400).json({
        success: false,
        message: 'Cannot perform bulk operations on your own account'
      });
    }

    let result;
    let updateData;

    switch (action) {
      case 'enable':
        updateData = { isEnabled: true };
        result = await User.updateMany(
          { _id: { $in: userIds } },
          updateData
        );
        break;

      case 'disable':
        updateData = { isEnabled: false };
        result = await User.updateMany(
          { _id: { $in: userIds } },
          updateData
        );
        break;

      case 'delete':
        updateData = {
          isEnabled: false,
          deletedAt: new Date()
        };
        result = await User.updateMany(
          { _id: { $in: userIds } },
          updateData
        );
        break;

      case 'update':
        // Only allow safe fields to be bulk updated
        const safeFields = {};
        if (data.businessUnit) safeFields.businessUnit = data.businessUnit;
        if (data.role) safeFields.role = data.role;

        result = await User.updateMany(
          { _id: { $in: userIds } },
          safeFields
        );
        break;

      default:
        return res.status(400).json({
          success: false,
          message: 'Invalid action'
        });
    }

    // Log the bulk operation
    const UniversityAudit = require('~/models/company/CompanyAudit');
    await UniversityAudit.logEvent({
      action: 'user_updated',
      resource: 'User Management',
      result: 'success',
      userId: req.user.id,
      userEmail: req.user.email,
      details: `Bulk ${action} performed on ${result.modifiedCount} users by ${req.user.email}`,
      metadata: {
        action,
        userCount: userIds.length,
        modifiedCount: result.modifiedCount
      },
      riskLevel: 'medium',
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    res.json({
      success: true,
      message: `Bulk ${action} completed`,
      modifiedCount: result.modifiedCount
    });
  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'bulkUpdateUsers' });
    res.status(sanitized.status).json(sanitized);
  }
};

// Export compliance data to Excel
const exportComplianceLogs = async (req, res) => {
  try {
    const ExcelJS = require('exceljs');
    const UniversityAudit = require('~/models/company/CompanyAudit');

    // Get recent audit logs (last 1000)
    const auditLogs = await UniversityAudit.getRecentLogs({ limit: 1000 });

    // Create workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Audit Logs');

    // Define columns
    worksheet.columns = [
      { header: 'Timestamp', key: 'timestamp', width: 20 },
      { header: 'User', key: 'user', width: 25 },
      { header: 'Email', key: 'email', width: 30 },
      { header: 'Department', key: 'businessUnit', width: 20 },
      { header: 'Action', key: 'action', width: 25 },
      { header: 'Resource', key: 'resource', width: 25 },
      { header: 'Result', key: 'result', width: 12 },
      { header: 'Risk Level', key: 'riskLevel', width: 12 },
      { header: 'IP Address', key: 'ipAddress', width: 15 },
      { header: 'Details', key: 'details', width: 50 }
    ];

    // Add rows
    auditLogs.forEach(log => {
      worksheet.addRow({
        timestamp: new Date(log.createdAt).toLocaleString(),
        user: log.userId?.name || log.userEmail || 'System',
        email: log.userEmail || 'N/A',
        businessUnit: log.businessUnit || 'N/A',
        action: log.action.replace(/_/g, ' ').toUpperCase(),
        resource: log.resource || 'N/A',
        result: log.result.toUpperCase(),
        riskLevel: log.riskLevel.toUpperCase(),
        ipAddress: log.ipAddress || 'N/A',
        details: log.details
      });
    });

    // Style header row
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0E0E0' }
    };

    // Set response headers
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=compliance-logs-${new Date().toISOString().split('T')[0]}.xlsx`);

    // Write to response
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    logger.error('Error exporting compliance logs:', error);
    const sanitized = sanitizeError(error, req, { operation: 'exportComplianceLogs' });
    res.status(sanitized.status).json(sanitized);
  }
};

// Export complete compliance data to Excel with multiple sheets
const exportCompleteCompliance = async (req, res) => {
  try {
    const ExcelJS = require('exceljs');
    const UniversityAudit = require('~/models/company/CompanyAudit');
    const { CompanyViolation, CompanyPolicy } = require('~/models/company');

    // Get data
    const [auditLogs, violations, policies, summary] = await Promise.all([
      UniversityAudit.getRecentLogs({ limit: 1000 }),
      UniversityViolation.find().sort({ createdAt: -1 }).limit(100).lean(),
      UniversityPolicy.find({ status: 'active' }).lean(),
      UniversityAudit.getComplianceSummary()
    ]);

    const workbook = new ExcelJS.Workbook();

    // Sheet 1: Summary
    const summarySheet = workbook.addWorksheet('Summary');
    summarySheet.columns = [
      { header: 'Metric', key: 'metric', width: 30 },
      { header: 'Value', key: 'value', width: 20 }
    ];
    summarySheet.addRows([
      { metric: 'Total Audit Logs', value: summary.totalAuditLogs },
      { metric: 'Active Violations', value: summary.activeViolations },
      { metric: 'Compliance Score', value: `${summary.complianceScore}%` },
      { metric: 'Last Audit Date', value: new Date(summary.lastAuditDate).toLocaleString() },
      { metric: 'Export Date', value: new Date().toLocaleString() }
    ]);
    summarySheet.getRow(1).font = { bold: true };
    summarySheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4472C4' }
    };
    summarySheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

    // Sheet 2: Audit Logs
    const auditSheet = workbook.addWorksheet('Audit Logs');
    auditSheet.columns = [
      { header: 'Timestamp', key: 'timestamp', width: 20 },
      { header: 'User', key: 'user', width: 25 },
      { header: 'Email', key: 'email', width: 30 },
      { header: 'Department', key: 'businessUnit', width: 20 },
      { header: 'Action', key: 'action', width: 25 },
      { header: 'Resource', key: 'resource', width: 25 },
      { header: 'Result', key: 'result', width: 12 },
      { header: 'Risk Level', key: 'riskLevel', width: 12 },
      { header: 'IP Address', key: 'ipAddress', width: 15 },
      { header: 'Details', key: 'details', width: 50 }
    ];
    auditLogs.forEach(log => {
      auditSheet.addRow({
        timestamp: new Date(log.createdAt).toLocaleString(),
        user: log.userId?.name || log.userEmail || 'System',
        email: log.userEmail || 'N/A',
        businessUnit: log.businessUnit || 'N/A',
        action: log.action.replace(/_/g, ' ').toUpperCase(),
        resource: log.resource || 'N/A',
        result: log.result.toUpperCase(),
        riskLevel: log.riskLevel.toUpperCase(),
        ipAddress: log.ipAddress || 'N/A',
        details: log.details
      });
    });
    auditSheet.getRow(1).font = { bold: true };
    auditSheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0E0E0' }
    };

    // Sheet 3: Violations
    const violationsSheet = workbook.addWorksheet('Violations');
    violationsSheet.columns = [
      { header: 'Timestamp', key: 'timestamp', width: 20 },
      { header: 'User', key: 'user', width: 25 },
      { header: 'Department', key: 'businessUnit', width: 20 },
      { header: 'Violation Type', key: 'violation', width: 30 },
      { header: 'Severity', key: 'severity', width: 12 },
      { header: 'Status', key: 'status', width: 15 },
      { header: 'Description', key: 'description', width: 50 }
    ];
    violations.forEach(v => {
      violationsSheet.addRow({
        timestamp: new Date(v.createdAt).toLocaleString(),
        user: v.userName || 'Unknown',
        businessUnit: v.businessUnit || 'N/A',
        violation: v.violationType || 'Unknown',
        severity: v.severity?.toUpperCase() || 'N/A',
        status: v.status || 'Open',
        description: v.description || 'No description'
      });
    });
    violationsSheet.getRow(1).font = { bold: true };
    violationsSheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFFF6B6B' }
    };
    violationsSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

    // Sheet 4: Active Policies
    const policiesSheet = workbook.addWorksheet('Active Policies');
    policiesSheet.columns = [
      { header: 'Policy Name', key: 'name', width: 40 },
      { header: 'Status', key: 'status', width: 15 },
      { header: 'Last Updated', key: 'updated', width: 20 },
      { header: 'Description', key: 'description', width: 60 }
    ];
    policies.forEach(p => {
      policiesSheet.addRow({
        name: p.name,
        status: p.status,
        updated: new Date(p.updatedAt).toLocaleString(),
        description: p.description || 'No description'
      });
    });
    policiesSheet.getRow(1).font = { bold: true };
    policiesSheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF70AD47' }
    };
    policiesSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

    // Set response headers
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=compliance-complete-export-${new Date().toISOString().split('T')[0]}.xlsx`);

    // Write to response
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    logger.error('Error exporting complete compliance data:', error);
    const sanitized = sanitizeError(error, req, { operation: 'exportCompleteCompliance' });
    res.status(sanitized.status).json(sanitized);
  }
};

// Export analytics data to Excel
const exportAnalyticsData = async (req, res) => {
  try {
    const ExcelJS = require('exceljs');
    const { timeframe = '7d', format = 'xlsx' } = req.query;

    // Calculate date range based on timeframe
    const endDate = new Date();
    const startDate = new Date();

    switch (timeframe) {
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
      case 'all':
        startDate.setFullYear(2000);
        break;
      default:
        startDate.setDate(startDate.getDate() - 7);
    }

    // ✅ REFACTORED: Fetch all analytics data using service functions
    const [metrics, hourlyUsage, costAnalysis, timeSeriesData, modelUsage] = await Promise.all([
      // Use getRealTimeMetrics service for usage and performance metrics
      getRealTimeMetrics(startDate),

      // Peak hours (keep as specialized query - uses $hour operator)
      CompanyUsage.aggregate([
        { $match: { requestTime: { $gte: startDate, $lte: endDate } } },
        { $group: { _id: { $hour: '$requestTime' }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 3 }
      ]),

      // Use getBusinessUnitBreakdown service for cost analysis by department
      getBusinessUnitBreakdown(startDate),

      // Use getTimeSeriesData service for daily trends
      getTimeSeriesData(startDate, '%Y-%m-%d'),

      // Use getModelUsageBreakdown service for model usage
      getModelUsageBreakdown(startDate)
    ]);

    // Map service response to expected format
    const usage = {
      totalRequests: metrics.totalRequests || 0,
      totalUsers: [], // Service doesn't track unique users array
      avgSessionTime: metrics.averageLatency || 0
    };

    const performance = {
      avgLatency: metrics.averageLatency || 0,
      successCount: metrics.totalRequests - metrics.errorCount,
      errorCount: metrics.errorCount || 0,
      totalRequests: metrics.totalRequests || 0
    };
    const successRate = performance.totalRequests > 0
      ? (performance.successCount / performance.totalRequests) * 100
      : 100;

    // Create workbook with multiple sheets
    const workbook = new ExcelJS.Workbook();

    // Sheet 1: Summary Metrics
    const summarySheet = workbook.addWorksheet('Summary');
    summarySheet.columns = [
      { header: 'Metric', key: 'metric', width: 35 },
      { header: 'Value', key: 'value', width: 25 }
    ];
    summarySheet.addRows([
      { metric: 'Time Period', value: timeframe },
      { metric: 'Export Date', value: new Date().toLocaleString() },
      { metric: 'Date Range', value: `${startDate.toLocaleDateString()} - ${endDate.toLocaleDateString()}` },
      { metric: '', value: '' },
      { metric: '=== USAGE METRICS ===', value: '' },
      { metric: 'Total API Requests', value: usage.totalRequests || 0 },
      { metric: 'Total Active Users', value: usage.totalUsers ? usage.totalUsers.length : 0 },
      { metric: 'Average Session Time (seconds)', value: Math.round((usage.avgSessionTime || 0) / 1000) },
      { metric: '', value: '' },
      { metric: '=== PERFORMANCE METRICS ===', value: '' },
      { metric: 'Average Latency (ms)', value: Math.round(performance.avgLatency || 0) },
      { metric: 'Success Rate (%)', value: Math.round(successRate * 100) / 100 },
      { metric: 'Error Rate (%)', value: Math.round((100 - successRate) * 100) / 100 },
      { metric: 'Total Successful Requests', value: performance.successCount || 0 },
      { metric: 'Total Failed Requests', value: performance.errorCount || 0 },
      { metric: '', value: '' },
      { metric: '=== COST METRICS ===', value: '' },
      { metric: 'Total Spend ($)', value: costAnalysis.reduce((sum, d) => sum + (d.totalCost || d.totalSpend || 0), 0).toFixed(6) },
      { metric: 'Average Cost per Request ($)', value: usage.totalRequests > 0 ? (costAnalysis.reduce((sum, d) => sum + (d.totalCost || d.totalSpend || 0), 0) / usage.totalRequests).toFixed(6) : '0.000000' }
    ]);
    summarySheet.getRow(1).font = { bold: true };
    summarySheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4472C4' }
    };
    summarySheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

    // Sheet 2: Cost Analysis by Department
    const costSheet = workbook.addWorksheet('Department Costs');
    costSheet.columns = [
      { header: 'Department', key: 'businessUnit', width: 30 },
      { header: 'Total Requests', key: 'requests', width: 18 },
      { header: 'Total Cost ($)', key: 'cost', width: 18 },
      { header: 'Avg Cost per Request ($)', key: 'avgCost', width: 25 }
    ];
    costAnalysis.forEach(dept => {
      costSheet.addRow({
        businessUnit: dept._id || 'Unknown',
        requests: dept.requestCount,
        cost: dept.totalSpend.toFixed(6),
        avgCost: dept.avgCostPerRequest.toFixed(6)
      });
    });
    costSheet.getRow(1).font = { bold: true };
    costSheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF70AD47' }
    };
    costSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

    // Sheet 3: Model Usage Breakdown
    const modelSheet = workbook.addWorksheet('Model Usage');
    modelSheet.columns = [
      { header: 'Model', key: 'model', width: 40 },
      { header: 'Request Count', key: 'requests', width: 18 },
      { header: 'Total Tokens', key: 'tokens', width: 18 },
      { header: 'Total Cost ($)', key: 'cost', width: 18 }
    ];
    modelUsage.forEach(model => {
      modelSheet.addRow({
        model: model._id || 'Unknown',
        requests: model.requestCount,
        tokens: model.totalTokens || 0,
        cost: (model.totalCost || 0).toFixed(6)
      });
    });
    modelSheet.getRow(1).font = { bold: true };
    modelSheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFFF6B6B' }
    };
    modelSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

    // Sheet 4: Time Series Data
    const timeSeriesSheet = workbook.addWorksheet('Daily Trends');
    timeSeriesSheet.columns = [
      { header: 'Date', key: 'date', width: 15 },
      { header: 'Requests', key: 'requests', width: 15 },
      { header: 'Active Users', key: 'users', width: 15 },
      { header: 'Cost ($)', key: 'cost', width: 15 }
    ];
    timeSeriesData.forEach(day => {
      timeSeriesSheet.addRow({
        date: day.date,
        requests: day.requests,
        users: day.users,
        cost: (day.cost || 0).toFixed(6)
      });
    });
    timeSeriesSheet.getRow(1).font = { bold: true };
    timeSeriesSheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFFFC000' }
    };
    timeSeriesSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

    // Sheet 5: Peak Hours
    const peakHoursSheet = workbook.addWorksheet('Peak Hours');
    peakHoursSheet.columns = [
      { header: 'Hour', key: 'hour', width: 20 },
      { header: 'Request Count', key: 'count', width: 20 }
    ];
    hourlyUsage.forEach(h => {
      const hour = h._id;
      const nextHour = (hour + 1) % 24;
      peakHoursSheet.addRow({
        hour: `${hour.toString().padStart(2, '0')}:00-${nextHour.toString().padStart(2, '0')}:00`,
        count: h.count
      });
    });
    peakHoursSheet.getRow(1).font = { bold: true };
    peakHoursSheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF9966FF' }
    };
    peakHoursSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

    // Set response headers
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=analytics-export-${new Date().toISOString().split('T')[0]}.xlsx`);

    // Write to response
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    logger.error('Error exporting analytics data:', error);
    const sanitized = sanitizeError(error, req, { operation: 'exportAnalyticsData' });
    res.status(sanitized.status).json(sanitized);
  }
};

// Change subscription plan
const changePlanData = async (req, res) => {
  try {
    const { newPlan, billingPeriod } = req.body;
    const UniversitySettings = require('~/models/company/CompanySettings');
    const UniversityAudit = require('~/models/company/CompanyAudit');

    // Validate plan
    const validPlans = ['basic', 'pro', 'enterprise'];
    if (!validPlans.includes(newPlan)) {
      return res.status(400).json({
        success: false,
        message: `Invalid plan. Must be one of: ${validPlans.join(', ')}`
      });
    }

    // Validate billing period
    const validPeriods = ['monthly', 'annual'];
    if (billingPeriod && !validPeriods.includes(billingPeriod)) {
      return res.status(400).json({
        success: false,
        message: `Invalid billing period. Must be one of: ${validPeriods.join(', ')}`
      });
    }

    // Get current settings
    const settings = await UniversitySettings.getSettings();
    const oldPlan = settings.subscription.currentPlan;

    // Update subscription plan
    const updates = {
      subscription: {
        ...settings.subscription,
        currentPlan: newPlan,
        billingPeriod: billingPeriod || settings.subscription.billingPeriod,
        planChangedAt: new Date()
      }
    };

    const updatedSettings = await UniversitySettings.updateSettings(updates, req.user.id);

    // Log the plan change
    await UniversityAudit.logEvent({
      action: 'subscription_plan_changed',
      resource: 'Subscription Management',
      result: 'success',
      userId: req.user.id,
      userEmail: req.user.email,
      details: `Subscription plan changed from ${oldPlan} to ${newPlan} by ${req.user.email}`,
      metadata: {
        oldPlan: oldPlan,
        newPlan: newPlan,
        billingPeriod: billingPeriod || settings.subscription.billingPeriod
      },
      riskLevel: 'medium',
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    res.json({
      success: true,
      message: `Successfully changed plan to ${newPlan}`,
      data: {
        currentPlan: newPlan,
        billingPeriod: billingPeriod || settings.subscription.billingPeriod,
        planChangedAt: updatedSettings.subscription.planChangedAt
      }
    });

  } catch (error) {
    const sanitized = sanitizeError(error, req, { operation: 'changePlanData' });
    res.status(sanitized.status).json(sanitized);
  }
};

// Download invoice as Excel
const downloadInvoice = async (req, res) => {
  try {
    const { invoiceId } = req.params;
    const { format = 'xlsx' } = req.query;
    const ExcelJS = require('exceljs');
    const UniversitySettings = require('~/models/company/CompanySettings');

    // Get subscription details
    const settings = await UniversitySettings.getSettings();
    const { currentPlan, billingPeriod } = settings.subscription;

    // Get total users
    const totalUsers = await User.countDocuments({
      $or: [
        { isEnabled: true },
        { isEnabled: { $exists: false } }
      ]
    });

    // Plan pricing
    const planPrices = {
      basic: 25,
      pro: 45,
      enterprise: 75
    };

    const pricePerUser = planPrices[currentPlan] || planPrices.pro;
    const totalAmount = pricePerUser * totalUsers;

    // Parse invoice ID to get date
    const invoiceDateMatch = invoiceId.match(/INV-(\d{6})-/);
    const invoiceDate = invoiceDateMatch
      ? new Date(invoiceDateMatch[1].substring(0, 4), parseInt(invoiceDateMatch[1].substring(4, 6)) - 1, 1)
      : new Date();

    // Create workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Invoice');

    // Add invoice header
    worksheet.mergeCells('A1:D1');
    worksheet.getCell('A1').value = 'EXTENSION LABS SUBSCRIPTION INVOICE';
    worksheet.getCell('A1').font = { size: 16, bold: true };
    worksheet.getCell('A1').alignment = { horizontal: 'center' };

    // Add invoice details
    worksheet.addRow([]);
    worksheet.addRow(['Invoice ID:', invoiceId]);
    worksheet.addRow(['Invoice Date:', invoiceDate.toLocaleDateString()]);
    worksheet.addRow(['Billing Period:', billingPeriod]);
    worksheet.addRow(['Plan:', currentPlan.toUpperCase()]);
    worksheet.addRow([]);

    // Add line items
    worksheet.addRow(['Description', 'Quantity', 'Unit Price', 'Total']);
    worksheet.getRow(worksheet.lastRow.number).font = { bold: true };
    worksheet.addRow([
      `${currentPlan.charAt(0).toUpperCase() + currentPlan.slice(1)} Plan Subscription`,
      totalUsers,
      `€${pricePerUser}`,
      `€${totalAmount.toLocaleString()}`
    ]);

    worksheet.addRow([]);
    worksheet.addRow(['', '', 'Subtotal:', `€${totalAmount.toLocaleString()}`]);
    worksheet.addRow(['', '', 'Tax (0%):', '€0']);
    worksheet.addRow(['', '', 'Total:', `€${totalAmount.toLocaleString()}`]);
    worksheet.getRow(worksheet.lastRow.number).font = { bold: true, size: 12 };

    // Set column widths
    worksheet.columns = [
      { width: 40 },
      { width: 15 },
      { width: 15 },
      { width: 20 }
    ];

    // Set response headers
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=${invoiceId}.xlsx`);

    // Write to response
    await workbook.xlsx.write(res);
    res.end();

  } catch (error) {
    logger.error('Error downloading invoice:', error);
    const sanitized = sanitizeError(error, req, { operation: 'downloadInvoice' });
    res.status(sanitized.status).json(sanitized);
  }
};

module.exports = {
  getDashboardData,
  getUsersData,
  getAnalyticsData,
  getBudgetsData,
  getSubscriptionData,
  getReportsData,
  getComplianceData,
  getSettingsData,
  updateUserData,
  updateBudgetData,
  updateSettingsData,
  createReport,
  deleteUser,
  toggleUserStatus,
  bulkUpdateUsers,
  exportComplianceLogs,
  exportCompleteCompliance,
  exportAnalyticsData,
  changePlanData,
  downloadInvoice
};
