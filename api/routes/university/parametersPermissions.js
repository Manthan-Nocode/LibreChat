const express = require('express');
const { authenticateRequest, requireUniversityAdmin } = require('../../server/middleware');const { checkSuperAdmin, logRoleInfo } = require('~/server/middleware/roles/university');
;
const { User } = require('../../db/models');
const { SystemRoles } = require('librechat-data-provider');
const { logger } = require('@librechat/data-schemas');

const router = express.Router();

// Apply authentication to all routes
router.use(authenticateRequest);
router.use(logRoleInfo);

// ============================================
// PARAMETERS PERMISSION MANAGEMENT
// ============================================

/**
 * GET /api/university/parameters/permissions/check/:userId
 * Check if a user has parameters access (for frontend use)
 */
router.get('/check/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    
    // Only allow users to check their own permissions or admins to check any
    if (req.user.id !== userId && req.user.role !== SystemRoles.SUPER_ADMIN && req.user.role !== SystemRoles.ADMIN) {
      return res.status(403).json({
        success: false,
        error: 'Unauthorized',
        message: 'Cannot check permissions for other users'
      });
    }
    
    const user = await User.findById(userId).select('role parametersAccess');
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    // Check if user has parameters access
    // - ADMIN and SUPER_ADMIN always have access
    // - Others need explicit parametersAccess permission
    const hasAccess = user.role === SystemRoles.ADMIN || 
                     user.role === SystemRoles.SUPER_ADMIN || 
                     user.parametersAccess === true;

    res.json({
      success: true,
      hasParametersAccess: hasAccess,
      role: user.role
    });
  } catch (error) {
    logger.error('Check parameters permission error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to check parameters permission',
      message: error.message
    });
  }
});

/**
 * PUT /api/university/parameters/permissions/toggle/:userId
 * Toggle parameters access for a specific user (Admin only)
 */
router.put('/toggle/:userId', checkSuperAdmin, async (req, res) => {
  try {
    const { userId } = req.params;
    const { enabled } = req.body;
    
    const user = await User.findById(userId).select('name email role parametersAccess');
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    // Prevent modification of admins (they always have access)
    if (user.role === SystemRoles.ADMIN || user.role === SystemRoles.SUPER_ADMIN) {
      return res.status(400).json({
        success: false,
        error: 'Cannot modify admin parameters access',
        message: 'Admins always have parameters access'
      });
    }

    const updatedUser = await User.findByIdAndUpdate(
      userId, 
      { parametersAccess: enabled },
      { new: true }
    ).select('name email role parametersAccess');

    logger.info(`Parameters access ${enabled ? 'granted' : 'revoked'} by ${req.user.email}:`, {
      targetUser: updatedUser.email,
      parametersAccess: updatedUser.parametersAccess
    });

    res.json({
      success: true,
      message: `Parameters access ${enabled ? 'granted to' : 'revoked from'} ${updatedUser.name}`,
      data: {
        user: updatedUser,
        hasParametersAccess: updatedUser.parametersAccess
      }
    });
  } catch (error) {
    logger.error('Toggle parameters permission error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to toggle parameters permission',
      message: error.message
    });
  }
});

/**
 * GET /api/university/parameters/permissions/users
 * Get all users with their parameters access status (Admin only)
 */
router.get('/users', checkSuperAdmin, async (req, res) => {
  try {
    const users = await User.find({})
      .select('name email role parametersAccess createdAt')
      .sort({ createdAt: -1 });

    const usersWithAccess = users.map(user => {
      const hasAccess = user.role === SystemRoles.ADMIN || 
                       user.role === SystemRoles.SUPER_ADMIN || 
                       user.parametersAccess === true;
      
      return {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        hasParametersAccess: hasAccess,
        canToggle: user.role !== SystemRoles.ADMIN && user.role !== SystemRoles.SUPER_ADMIN,
        parametersAccess: user.parametersAccess || false
      };
    });

    res.json({
      success: true,
      data: usersWithAccess
    });
  } catch (error) {
    logger.error('Get users parameters permissions error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get users parameters permissions',
      message: error.message
    });
  }
});

/**
 * POST /api/university/parameters/permissions/bulk
 * Bulk toggle parameters access for users by role (Admin only)
 */
router.post('/bulk', checkSuperAdmin, async (req, res) => {
  try {
    const { targetRole, enabled } = req.body;
    
    if (!Object.values(SystemRoles).includes(targetRole)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid role'
      });
    }

    // Prevent modification of admin roles
    if (targetRole === SystemRoles.ADMIN || targetRole === SystemRoles.SUPER_ADMIN) {
      return res.status(400).json({
        success: false,
        error: 'Cannot modify admin parameters access',
        message: 'Admins always have parameters access'
      });
    }

    const result = await User.updateMany(
      { role: targetRole },
      { $set: { parametersAccess: enabled } }
    );

    logger.info(`Bulk parameters access ${enabled ? 'granted' : 'revoked'} by ${req.user.email}:`, {
      targetRole,
      enabled,
      usersAffected: result.modifiedCount
    });

    res.json({
      success: true,
      message: `Parameters access ${enabled ? 'granted to' : 'revoked from'} ${result.modifiedCount} users with role ${targetRole}`,
      data: {
        targetRole,
        enabled,
        usersAffected: result.modifiedCount
      }
    });
  } catch (error) {
    logger.error('Bulk parameters permission toggle error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to bulk toggle parameters permissions',
      message: error.message
    });
  }
});

module.exports = router;