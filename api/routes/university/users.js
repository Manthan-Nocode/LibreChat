const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const { UniversityRoles, RoleUtils } = require('../../constants/Roles');
const { User } = require('../../db/models');
const { UniversityUsage } = require('../../models/university');
const AuditService = require('../../services/AuditService');
const rateLimitingService = require('../../services/RateLimitingService');
const { logger } = require('@librechat/data-schemas');

const router = express.Router();

// Apply enterprise authentication and admin check to all routes
router.use(requireJwtAuth);
router.use(checkAdminOrHigher);

// ============================================
// USER CRUD OPERATIONS
// ============================================

/**
 * GET /api/university/users - Get all users with filtering and pagination
 */
router.get('/', async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search = '',
      role = '',
      department = '',
      status = '',
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const skip = (page - 1) * limit;

    // Build query
    const query = {};
    
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { username: { $regex: search, $options: 'i' } }
      ];
    }

    if (role) {
      query.role = role;
    }

    if (department) {
      query.department = department;
    }

    if (status === 'active') {
      query.disabled = false;
    } else if (status === 'disabled') {
      query.disabled = true;
    }

    // Build sort
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Get users with pagination
    const [users, total] = await Promise.all([
      User.find(query)
        .select('-password -__v -plugins')
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      User.countDocuments(query)
    ]);

    // Get usage statistics for users
    const userIds = users.map(user => user._id);
    const usageStats = await UniversityUsage.aggregate([
      { $match: { userId: { $in: userIds } } },
      {
        $group: {
          _id: '$userId',
          totalRequests: { $sum: 1 },
          totalTokens: { $sum: '$tokensUsed.total' },
          totalCost: { $sum: '$cost.total' },
          lastActivity: { $max: '$requestTime' }
        }
      }
    ]);

    // Create usage map
    const usageMap = new Map();
    usageStats.forEach(stat => {
      usageMap.set(stat._id.toString(), stat);
    });

    // Add usage data to users
    const usersWithUsage = users.map(user => {
      const usage = usageMap.get(user._id.toString()) || {
        totalRequests: 0,
        totalTokens: 0,
        totalCost: 0,
        lastActivity: null
      };

      return {
        ...user,
        usage,
        quotaStatus: rateLimitingService.getQuotaStatus(user._id, user.role)
      };
    });

    res.json({
      success: true,
      data: usersWithUsage,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      },
      filters: {
        search,
        role,
        department,
        status,
        sortBy,
        sortOrder
      }
    });

  } catch (error) {
    logger.error('[UserManagement] Get users error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve users'
    });
  }
});

/**
 * GET /api/university/users/:id - Get single user by ID
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id)
      .select('-password -__v -plugins')
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    // Get user usage statistics
    const usage = await UniversityUsage.aggregate([
      { $match: { userId: user._id } },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          totalTokens: { $sum: '$tokensUsed.total' },
          totalCost: { $sum: '$cost.total' },
          lastActivity: { $max: '$requestTime' },
          firstActivity: { $min: '$requestTime' }
        }
      }
    ]);

    // Get user quota status
    const quotaStatus = rateLimitingService.getQuotaStatus(user._id, user.role);

    // Get user activity by model
    const modelUsage = await UniversityUsage.aggregate([
      { $match: { userId: user._id } },
      {
        $group: {
          _id: '$model',
          requests: { $sum: 1 },
          tokens: { $sum: '$tokensUsed.total' },
          cost: { $sum: '$cost.total' }
        }
      },
      { $sort: { requests: -1 } }
    ]);

    res.json({
      success: true,
      data: {
        ...user,
        usage: usage[0] || {
          totalRequests: 0,
          totalTokens: 0,
          totalCost: 0,
          lastActivity: null,
          firstActivity: null
        },
        quotaStatus,
        modelUsage
      }
    });

  } catch (error) {
    logger.error('[UserManagement] Get user error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve user'
    });
  }
});

/**
 * POST /api/university/users - Create new user
 */
router.post('/', async (req, res) => {
  try {
    const {
      email,
      name,
      username,
      role = 'STUDENT',
      department,
      password
    } = req.body;

    // Validate input
    if (!email || !name || !username || !password) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields'
      });
    }

    // Validate role
    if (!RoleUtils.isValidRole(role)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid role'
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [
        { email },
        { username }
      ]
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: 'User with this email or username already exists'
      });
    }

    // Create user
    const user = new User({
      email,
      name,
      username,
      role,
      department,
      password,
      provider: 'local',
      emailVerified: true
    });

    await user.save();

    // Log user creation
    await AuditService.logUserAction(
      req.user._id,
      req.user.email,
      req.user.role,
      'USER_CREATED',
      user,
      `Created new user: ${email}`,
      req.ip,
      { role, department }
    );

    // Get user data without password
    const userResponse = user.toObject();
    delete userResponse.password;

    res.status(201).json({
      success: true,
      data: userResponse,
      message: 'User created successfully'
    });

  } catch (error) {
    logger.error('[UserManagement] Create user error:', error);
    
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: Object.values(error.errors).map(e => ({
          field: e.path,
          message: e.message
        }))
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to create user'
    });
  }
});

/**
 * PUT /api/university/users/:id - Update user
 */
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      email,
      username,
      role,
      department,
      disabled
    } = req.body;

    // Find user
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    // Store old values for audit
    const oldValues = {
      name: user.name,
      email: user.email,
      username: user.username,
      role: user.role,
      department: user.department,
      disabled: user.disabled
    };

    // Update user
    if (name !== undefined) user.name = name;
    if (email !== undefined) user.email = email;
    if (username !== undefined) user.username = username;
    if (role !== undefined) {
      if (!RoleUtils.isValidRole(role)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid role'
        });
      }
      user.role = role;
    }
    if (department !== undefined) user.department = department;
    if (disabled !== undefined) user.disabled = disabled;

    await user.save();

    // Real-time synchronization for permission and role changes
    const realTimeSyncManager = req.app.locals.webSocket?.realTimeSyncManager;
    let roleChanged = false;
    let permissionsChanged = false;

    // Log user update and check for critical changes
    const changedFields = [];
    Object.keys(oldValues).forEach(key => {
      if (oldValues[key] !== user[key]) {
        changedFields.push({
          field: key,
          oldValue: oldValues[key],
          newValue: user[key]
        });

        // Track role and permission changes for real-time sync
        if (key === 'role') roleChanged = true;
        if (key === 'disabled') permissionsChanged = true;
      }
    });

    // Send real-time updates for critical changes
    if (realTimeSyncManager && (roleChanged || permissionsChanged)) {
      // Handle permission changes that instantly affect user
      realTimeSyncManager.handlePermissionChange({
        userId: user._id.toString(),
        newPermissions: {
          disabled: user.disabled,
          department: user.department,
          canAccessUniversity: !user.disabled
        },
        newRole: user.role,
        adminId: req.user._id.toString(),
        reason: `Admin update: ${changedFields.map(c => `${c.field} changed`).join(', ')}`
      });

      // If role changed, might affect quota limits too
      if (roleChanged && user.role) {
        const defaultQuotas = {
          'STUDENT': { daily: 50, monthly: 1000 },
          'FACULTY': { daily: 200, monthly: 5000 },
          'DEPARTMENT_ADMIN': { daily: 500, monthly: 10000 },
          'ADMIN': { daily: -1, monthly: -1 } // Unlimited
        };

        const newQuota = defaultQuotas[user.role] || defaultQuotas['STUDENT'];
        
        realTimeSyncManager.handleQuotaChange({
          userId: user._id.toString(),
          departmentId: user.department,
          newQuota,
          quotaType: 'role-based',
          adminId: req.user._id.toString()
        });
      }
    }

    if (changedFields.length > 0) {
      await AuditService.logUserAction(
        req.user._id,
        req.user.email,
        req.user.role,
        'USER_UPDATED',
        user,
        `Updated user: ${user.email}`,
        req.ip,
        { 
          changedFields,
          realTimeSync: {
            roleChanged,
            permissionsChanged,
            notificationsSent: !!(realTimeSyncManager && (roleChanged || permissionsChanged))
          }
        }
      );
    }

    // Get user data without password
    const userResponse = user.toObject();
    delete userResponse.password;

    res.json({
      success: true,
      data: userResponse,
      message: 'User updated successfully with real-time sync',
      realTimeSync: {
        roleChanged,
        permissionsChanged,
        notificationsSent: !!(realTimeSyncManager && (roleChanged || permissionsChanged)),
        timestamp: Date.now()
      }
    });

  } catch (error) {
    logger.error('[UserManagement] Update user error:', error);
    
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: Object.values(error.errors).map(e => ({
          field: e.path,
          message: e.message
        }))
      });
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        error: 'Email or username already exists'
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to update user'
    });
  }
});

/**
 * DELETE /api/university/users/:id - Delete user
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Don't allow deletion of current user
    if (id === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        error: 'Cannot delete your own account'
      });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    // Store user info for audit
    const userInfo = {
      id: user._id,
      email: user.email,
      name: user.name,
      role: user.role
    };

    // Delete user
    await User.findByIdAndDelete(id);

    // Log user deletion
    await AuditService.logUserAction(
      req.user._id,
      req.user.email,
      req.user.role,
      'USER_DELETED',
      userInfo,
      `Deleted user: ${user.email}`,
      req.ip,
      userInfo
    );

    // Reset user quota
    rateLimitingService.resetQuota(id);

    res.json({
      success: true,
      message: 'User deleted successfully'
    });

  } catch (error) {
    logger.error('[UserManagement] Delete user error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete user'
    });
  }
});

// ============================================
// USER BULK OPERATIONS
// ============================================

/**
 * POST /api/university/users/bulk/update-roles - Update roles for multiple users
 */
router.post('/bulk/update-roles', async (req, res) => {
  try {
    const { userIds, newRole } = req.body;

    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'User IDs array is required'
      });
    }

    if (!RoleUtils.isValidRole(newRole)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid role'
      });
    }

    // Don't allow updating current user's role
    const filteredIds = userIds.filter(id => id !== req.user._id.toString());

    const result = await User.updateMany(
      { _id: { $in: filteredIds } },
      { role: newRole }
    );

    // Log bulk role update
    await AuditService.logUserAction(
      req.user._id,
      req.user.email,
      req.user.role,
      'BULK_ROLE_UPDATE',
      { userIds: filteredIds, newRole },
      `Bulk role update: ${result.modifiedCount} users updated to ${newRole}`,
      req.ip,
      { userIds: filteredIds, newRole, modifiedCount: result.modifiedCount }
    );

    res.json({
      success: true,
      message: `Updated ${result.modifiedCount} users to role: ${newRole}`,
      modifiedCount: result.modifiedCount
    });

  } catch (error) {
    logger.error('[UserManagement] Bulk role update error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update user roles'
    });
  }
});

/**
 * POST /api/university/users/bulk/update-departments - Update departments for multiple users
 */
router.post('/bulk/update-departments', async (req, res) => {
  try {
    const { userIds, newDepartment } = req.body;

    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'User IDs array is required'
      });
    }

    if (!newDepartment) {
      return res.status(400).json({
        success: false,
        error: 'Department is required'
      });
    }

    const result = await User.updateMany(
      { _id: { $in: userIds } },
      { department: newDepartment }
    );

    // Log bulk department update
    await AuditService.logUserAction(
      req.user._id,
      req.user.email,
      req.user.role,
      'BULK_DEPARTMENT_UPDATE',
      { userIds, newDepartment },
      `Bulk department update: ${result.modifiedCount} users updated to ${newDepartment}`,
      req.ip,
      { userIds, newDepartment, modifiedCount: result.modifiedCount }
    );

    res.json({
      success: true,
      message: `Updated ${result.modifiedCount} users to department: ${newDepartment}`,
      modifiedCount: result.modifiedCount
    });

  } catch (error) {
    logger.error('[UserManagement] Bulk department update error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update user departments'
    });
  }
});

/**
 * POST /api/university/users/bulk/disable - Disable multiple users
 */
router.post('/bulk/disable', async (req, res) => {
  try {
    const { userIds } = req.body;

    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'User IDs array is required'
      });
    }

    // Don't allow disabling current user
    const filteredIds = userIds.filter(id => id !== req.user._id.toString());

    const result = await User.updateMany(
      { _id: { $in: filteredIds } },
      { disabled: true }
    );

    // Log bulk disable
    await AuditService.logUserAction(
      req.user._id,
      req.user.email,
      req.user.role,
      'BULK_USER_DISABLE',
      { userIds: filteredIds },
      `Bulk disable: ${result.modifiedCount} users disabled`,
      req.ip,
      { userIds: filteredIds, modifiedCount: result.modifiedCount }
    );

    res.json({
      success: true,
      message: `Disabled ${result.modifiedCount} users`,
      modifiedCount: result.modifiedCount
    });

  } catch (error) {
    logger.error('[UserManagement] Bulk disable error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to disable users'
    });
  }
});

/**
 * POST /api/university/users/bulk/enable - Enable multiple users
 */
router.post('/bulk/enable', async (req, res) => {
  try {
    const { userIds } = req.body;

    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'User IDs array is required'
      });
    }

    const result = await User.updateMany(
      { _id: { $in: userIds } },
      { disabled: false }
    );

    // Log bulk enable
    await AuditService.logUserAction(
      req.user._id,
      req.user.email,
      req.user.role,
      'BULK_USER_ENABLE',
      { userIds },
      `Bulk enable: ${result.modifiedCount} users enabled`,
      req.ip,
      { userIds, modifiedCount: result.modifiedCount }
    );

    res.json({
      success: true,
      message: `Enabled ${result.modifiedCount} users`,
      modifiedCount: result.modifiedCount
    });

  } catch (error) {
    logger.error('[UserManagement] Bulk enable error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to enable users'
    });
  }
});

// ============================================
// USER QUOTA MANAGEMENT
// ============================================

/**
 * POST /api/university/users/:id/reset-quota - Reset user quota
 */
router.post('/:id/reset-quota', async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    // Reset quota
    rateLimitingService.resetQuota(id);

    // Log quota reset
    await AuditService.logUserAction(
      req.user._id,
      req.user.email,
      req.user.role,
      'QUOTA_RESET',
      user,
      `Reset quota for user: ${user.email}`,
      req.ip,
      { userId: id }
    );

    res.json({
      success: true,
      message: 'User quota reset successfully'
    });

  } catch (error) {
    logger.error('[UserManagement] Reset quota error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to reset user quota'
    });
  }
});

/**
 * GET /api/university/users/:id/quota - Get user quota status
 */
router.get('/:id/quota', async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    const quotaStatus = rateLimitingService.getQuotaStatus(id, user.role);

    res.json({
      success: true,
      data: {
        user: {
          id: user._id,
          email: user.email,
          name: user.name,
          role: user.role
        },
        quota: quotaStatus
      }
    });

  } catch (error) {
    logger.error('[UserManagement] Get quota error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get user quota'
    });
  }
});

// ============================================
// USER STATISTICS
// ============================================

/**
 * GET /api/university/users/statistics - Get user statistics
 */
router.get('/statistics/overview', async (req, res) => {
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

    // Get user statistics
    const [
      totalUsers,
      activeUsers,
      newUsers,
      userByRole,
      userByDepartment,
      activeUsersData
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ disabled: false }),
      User.countDocuments({ createdAt: { $gte: startDate } }),
      User.aggregate([
        { $group: { _id: '$role', count: { $sum: 1 } } }
      ]),
      User.aggregate([
        { $group: { _id: '$department', count: { $sum: 1 } } }
      ]),
      UniversityUsage.aggregate([
        { $match: { requestTime: { $gte: startDate } } },
        { $group: { _id: '$userId', lastActivity: { $max: '$requestTime' } } }
      ])
    ]);

    const activeUsersCount = activeUsersData.length;

    res.json({
      success: true,
      data: {
        totalUsers,
        activeUsers,
        newUsers,
        activeUsersCount,
        userByRole,
        userByDepartment,
        timeframe
      }
    });

  } catch (error) {
    logger.error('[UserManagement] Get statistics error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get user statistics'
    });
  }
});

module.exports = router;