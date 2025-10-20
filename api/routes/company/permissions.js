const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkSuperAdmin, logRoleInfo } = require('../../server/middleware/roles/university');
const { User } = require('../../db/models');
const { SystemRoles, roleDefaults } = require('librechat-data-provider');
const { logger } = require('@librechat/data-schemas');

const router = express.Router();

// Apply authentication and super admin check to all routes
router.use(requireJwtAuth);
router.use(logRoleInfo);
router.use(checkSuperAdmin);

// ============================================
// PERMISSION MANAGEMENT (SUPER ADMIN ONLY)
// ============================================

/**
 * GET /api/university/permissions/roles
 * Get all available roles and their default permissions
 */
router.get('/roles', async (req, res) => {
  try {
    const roles = Object.keys(SystemRoles).map(roleKey => ({
      role: SystemRoles[roleKey],
      permissions: roleDefaults[SystemRoles[roleKey]]?.permissions || {},
      isSystemRole: true
    }));

    res.json({
      success: true,
      data: {
        roles,
        availableRoles: Object.values(SystemRoles),
        permissionTypes: [
          'PROMPTS', 'BOOKMARKS', 'MEMORIES', 'AGENTS', 
          'MULTI_CONVO', 'TEMPORARY_CHAT', 'RUN_CODE', 
          'WEB_SEARCH', 'MARKETPLACE', 'FILE_SEARCH', 'FILE_CITATIONS'
        ]
      }
    });
  } catch (error) {
    logger.error('Get roles error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get roles',
      message: error.message
    });
  }
});

/**
 * GET /api/university/permissions/user/:userId
 * Get specific user's current permissions
 */
router.get('/user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    
    const user = await User.findById(userId).select('name email role permissions');
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found',
        message: `User with ID ${userId} not found`
      });
    }

    // Get default permissions for user's role
    const defaultPermissions = roleDefaults[user.role]?.permissions || {};
    
    // Merge with any custom permissions (if user has custom overrides)
    const effectivePermissions = { ...defaultPermissions, ...(user.permissions || {}) };

    res.json({
      success: true,
      data: {
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role
        },
        defaultPermissions,
        customPermissions: user.permissions || {},
        effectivePermissions,
        hasCustomPermissions: !!(user.permissions && Object.keys(user.permissions).length > 0)
      }
    });
  } catch (error) {
    logger.error('Get user permissions error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get user permissions',
      message: error.message
    });
  }
});

/**
 * PUT /api/university/permissions/user/:userId
 * Update specific user's role and/or custom permissions (Super Admin only)
 */
router.put('/user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { role, customPermissions, resetToDefaults } = req.body;
    
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found',
        message: `User with ID ${userId} not found`
      });
    }

    // Prevent modification of other Super Admins (safety check)
    if (user.role === SystemRoles.SUPER_ADMIN && user._id.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        error: 'Cannot modify other Super Admins',
        message: 'Super Admins can only modify their own permissions'
      });
    }

    const updateData = {};

    // Update role if provided and valid
    if (role && Object.values(SystemRoles).includes(role)) {
      updateData.role = role;
    }

    // Handle permissions update
    if (resetToDefaults) {
      // Clear custom permissions to use role defaults
      updateData.permissions = undefined;
    } else if (customPermissions) {
      // Set custom permissions (will override role defaults)
      updateData.permissions = customPermissions;
    }

    const updatedUser = await User.findByIdAndUpdate(userId, updateData, { new: true })
      .select('name email role permissions');

    logger.info(`User permissions updated by Super Admin ${req.user.email}:`, {
      targetUser: updatedUser.email,
      newRole: updatedUser.role,
      hasCustomPermissions: !!(updatedUser.permissions && Object.keys(updatedUser.permissions).length > 0)
    });

    res.json({
      success: true,
      message: `Successfully updated permissions for ${updatedUser.name}`,
      data: {
        user: updatedUser,
        effectivePermissions: {
          ...roleDefaults[updatedUser.role]?.permissions,
          ...(updatedUser.permissions || {})
        }
      }
    });
  } catch (error) {
    logger.error('Update user permissions error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update user permissions',
      message: error.message
    });
  }
});

/**
 * POST /api/university/permissions/bulk/update-feature
 * Bulk enable/disable specific features for users by role (Super Admin only)
 */
router.post('/bulk/update-feature', async (req, res) => {
  try {
    const { targetRole, featureType, permission, enabled } = req.body;
    
    if (!Object.values(SystemRoles).includes(targetRole)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid role',
        message: `Role must be one of: ${Object.values(SystemRoles).join(', ')}`
      });
    }

    // Prevent modification of Super Admin permissions
    if (targetRole === SystemRoles.SUPER_ADMIN) {
      return res.status(403).json({
        success: false,
        error: 'Cannot modify Super Admin permissions',
        message: 'Super Admin permissions are protected'
      });
    }

    const permissionPath = `permissions.${featureType}.${permission}`;
    const updateData = { [permissionPath]: enabled };

    const result = await User.updateMany(
      { role: targetRole },
      { $set: updateData }
    );

    logger.info(`Bulk permission update by Super Admin ${req.user.email}:`, {
      targetRole,
      featureType,
      permission,
      enabled,
      usersAffected: result.modifiedCount
    });

    res.json({
      success: true,
      message: `Updated ${featureType}.${permission} to ${enabled} for ${result.modifiedCount} users with role ${targetRole}`,
      data: {
        targetRole,
        featureType,
        permission,
        enabled,
        usersAffected: result.modifiedCount
      }
    });
  } catch (error) {
    logger.error('Bulk feature update error:', error);
    res.status(500).json({
      success: false,
      error: 'Bulk feature update failed',
      message: error.message
    });
  }
});

/**
 * GET /api/university/permissions/preview/:role
 * Preview what permissions a role would have
 */
router.get('/preview/:role', async (req, res) => {
  try {
    const { role } = req.params;
    
    if (!Object.values(SystemRoles).includes(role)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid role',
        message: `Role must be one of: ${Object.values(SystemRoles).join(', ')}`
      });
    }

    const permissions = roleDefaults[role]?.permissions || {};
    
    // Convert permissions to readable format
    const readablePermissions = {};
    Object.entries(permissions).forEach(([permType, perms]) => {
      readablePermissions[permType] = {};
      Object.entries(perms).forEach(([perm, enabled]) => {
        readablePermissions[permType][perm] = {
          enabled,
          description: getPermissionDescription(permType, perm)
        };
      });
    });

    res.json({
      success: true,
      data: {
        role,
        permissions: readablePermissions,
        summary: {
          canUseAgents: permissions.AGENTS?.USE || false,
          canRunCode: permissions.RUN_CODE?.USE || false,
          canWebSearch: permissions.WEB_SEARCH?.USE || false,
          canUseMarketplace: permissions.MARKETPLACE?.USE || false,
          canMultiConvo: permissions.MULTI_CONVO?.USE || false
        }
      }
    });
  } catch (error) {
    logger.error('Permission preview error:', error);
    res.status(500).json({
      success: false,
      error: 'Permission preview failed',
      message: error.message
    });
  }
});

// Helper function for permission descriptions
function getPermissionDescription(permType, perm) {
  const descriptions = {
    PROMPTS: {
      USE: 'Can use existing prompts',
      CREATE: 'Can create new prompts',
      SHARED_GLOBAL: 'Can access globally shared prompts'
    },
    AGENTS: {
      USE: 'Can use AI agents',
      CREATE: 'Can create custom agents',
      SHARED_GLOBAL: 'Can access globally shared agents'
    },
    RUN_CODE: {
      USE: 'Can execute code in conversations (artifacts)'
    },
    WEB_SEARCH: {
      USE: 'Can perform web searches'
    },
    MARKETPLACE: {
      USE: 'Can access the AI marketplace'
    },
    MULTI_CONVO: {
      USE: 'Can have multiple conversations'
    },
    FILE_SEARCH: {
      USE: 'Can search through uploaded files'
    }
  };

  return descriptions[permType]?.[perm] || `${permType}.${perm} permission`;
}

module.exports = router;