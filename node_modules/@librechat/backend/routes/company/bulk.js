const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkBulkOperations, logRoleInfo } = require('../../server/middleware/roles/university');
const { User } = require('../../db/models');
const { SystemRoles } = require('librechat-data-provider');
const { logger } = require('@librechat/data-schemas');

const router = express.Router();

// Apply authentication and super admin check to all routes
router.use(requireJwtAuth);
router.use(logRoleInfo);
router.use(checkBulkOperations);

// ============================================
// BULK USER OPERATIONS
// ============================================

/**
 * POST /api/university/bulk/users/update-roles
 * Bulk update user roles
 */
router.post('/users/update-roles', async (req, res) => {
  try {
    const { userIds, newRole } = req.body;
    
    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid user IDs',
        message: 'userIds must be a non-empty array'
      });
    }
    
    if (!Object.values(SystemRoles).includes(newRole)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid role',
        message: `Role must be one of: ${Object.values(SystemRoles).join(', ')}`
      });
    }
    
    const result = await User.updateMany(
      { _id: { $in: userIds } },
      { $set: { role: newRole } }
    );
    
    logger.info(`Bulk role update: ${result.modifiedCount} users updated to ${newRole} by ${req.user.email}`);
    
    res.json({
      success: true,
      message: `Successfully updated ${result.modifiedCount} users`,
      modifiedCount: result.modifiedCount,
      newRole
    });
    
  } catch (error) {
    logger.error('Bulk role update error:', error);
    res.status(500).json({
      success: false,
      error: 'Bulk role update failed',
      message: error.message
    });
  }
});

/**
 * POST /api/university/bulk/users/update-departments
 * Bulk update user departments
 */
router.post('/users/update-departments', async (req, res) => {
  try {
    const { userIds, department } = req.body;
    
    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid user IDs',
        message: 'userIds must be a non-empty array'
      });
    }
    
    if (!department || typeof department !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Invalid department',
        message: 'department must be a non-empty string'
      });
    }
    
    const result = await User.updateMany(
      { _id: { $in: userIds } },
      { $set: { department } }
    );
    
    logger.info(`Bulk department update: ${result.modifiedCount} users moved to ${department} by ${req.user.email}`);
    
    res.json({
      success: true,
      message: `Successfully moved ${result.modifiedCount} users to ${department}`,
      modifiedCount: result.modifiedCount,
      department
    });
    
  } catch (error) {
    logger.error('Bulk department update error:', error);
    res.status(500).json({
      success: false,
      error: 'Bulk department update failed',
      message: error.message
    });
  }
});

/**
 * POST /api/university/bulk/users/update-status
 * Bulk activate/suspend users
 */
router.post('/users/update-status', async (req, res) => {
  try {
    const { userIds, status } = req.body;
    
    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid user IDs',
        message: 'userIds must be a non-empty array'
      });
    }
    
    if (!['active', 'suspended'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid status',
        message: 'status must be either "active" or "suspended"'
      });
    }
    
    // For suspension, we'll set a suspended flag and disable the user
    const updateData = status === 'suspended' 
      ? { suspended: true, enabled: false }
      : { suspended: false, enabled: true };
    
    const result = await User.updateMany(
      { _id: { $in: userIds } },
      { $set: updateData }
    );
    
    logger.info(`Bulk status update: ${result.modifiedCount} users ${status} by ${req.user.email}`);
    
    res.json({
      success: true,
      message: `Successfully ${status === 'suspended' ? 'suspended' : 'activated'} ${result.modifiedCount} users`,
      modifiedCount: result.modifiedCount,
      status
    });
    
  } catch (error) {
    logger.error('Bulk status update error:', error);
    res.status(500).json({
      success: false,
      error: 'Bulk status update failed',
      message: error.message
    });
  }
});

/**
 * DELETE /api/university/bulk/users/delete
 * Bulk delete users (EXTREME CAUTION)
 */
router.delete('/users/delete', async (req, res) => {
  try {
    const { userIds, confirmDelete } = req.body;
    
    if (!confirmDelete || confirmDelete !== 'I UNDERSTAND THIS WILL PERMANENTLY DELETE USERS') {
      return res.status(400).json({
        success: false,
        error: 'Confirmation required',
        message: 'Must provide exact confirmation string to proceed with bulk deletion'
      });
    }
    
    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid user IDs',
        message: 'userIds must be a non-empty array'
      });
    }
    
    // Prevent deletion of Super Admins
    const superAdmins = await User.find({
      _id: { $in: userIds },
      role: SystemRoles.SUPER_ADMIN
    });
    
    if (superAdmins.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Cannot delete Super Admins',
        message: `Found ${superAdmins.length} Super Admin(s) in deletion list. Super Admins cannot be deleted.`,
        superAdminIds: superAdmins.map(u => u._id)
      });
    }
    
    const result = await User.deleteMany({ _id: { $in: userIds } });
    
    logger.warn(`BULK DELETION: ${result.deletedCount} users permanently deleted by ${req.user.email}`, {
      deletedUserIds: userIds,
      adminUser: req.user.email
    });
    
    res.json({
      success: true,
      message: `Successfully deleted ${result.deletedCount} users`,
      deletedCount: result.deletedCount,
      warning: 'This action is permanent and cannot be undone'
    });
    
  } catch (error) {
    logger.error('Bulk delete error:', error);
    res.status(500).json({
      success: false,
      error: 'Bulk deletion failed',
      message: error.message
    });
  }
});

// ============================================
// BULK ANALYTICS & EXPORT
// ============================================

/**
 * GET /api/university/bulk/users/analytics
 * Get comprehensive user analytics
 */
router.get('/users/analytics', async (req, res) => {
  try {
    const [
      totalUsers,
      roleDistribution,
      departmentDistribution,
      verifiedUsers,
      suspendedUsers
    ] = await Promise.all([
      User.countDocuments(),
      User.aggregate([
        { $group: { _id: '$role', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      User.aggregate([
        { $match: { department: { $exists: true, $ne: null } } },
        { $group: { _id: '$department', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      User.countDocuments({ emailVerified: true }),
      User.countDocuments({ suspended: true })
    ]);
    
    const analytics = {
      summary: {
        totalUsers,
        verifiedUsers,
        suspendedUsers,
        activeUsers: totalUsers - suspendedUsers
      },
      distribution: {
        byRole: roleDistribution,
        byDepartment: departmentDistribution
      },
      calculated: {
        verificationRate: ((verifiedUsers / totalUsers) * 100).toFixed(1),
        suspensionRate: ((suspendedUsers / totalUsers) * 100).toFixed(1)
      }
    };
    
    res.json({
      success: true,
      data: analytics,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error('Bulk analytics error:', error);
    res.status(500).json({
      success: false,
      error: 'Analytics generation failed',
      message: error.message
    });
  }
});

/**
 * POST /api/university/bulk/export/users
 * Export user data in various formats
 */
router.post('/export/users', async (req, res) => {
  try {
    const { format = 'json', fields = [], filters = {} } = req.body;
    
    if (!['json', 'csv'].includes(format)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid format',
        message: 'Format must be either "json" or "csv"'
      });
    }
    
    // Build the field projection
    const defaultFields = ['name', 'email', 'role', 'department', 'emailVerified', 'createdAt'];
    const selectedFields = fields.length > 0 ? fields : defaultFields;
    const projection = selectedFields.reduce((acc, field) => {
      acc[field] = 1;
      return acc;
    }, {});
    
    const users = await User.find(filters, projection).sort({ createdAt: -1 });
    
    if (format === 'csv') {
      // Convert to CSV format
      const csvHeader = selectedFields.join(',');
      const csvRows = users.map(user => 
        selectedFields.map(field => {
          const value = user[field];
          return typeof value === 'string' && value.includes(',') ? `"${value}"` : value;
        }).join(',')
      );
      const csvContent = [csvHeader, ...csvRows].join('\n');
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="university-users-${new Date().toISOString().split('T')[0]}.csv"`);
      return res.send(csvContent);
    }
    
    res.json({
      success: true,
      data: users,
      metadata: {
        totalRecords: users.length,
        fields: selectedFields,
        filters,
        exportedAt: new Date().toISOString()
      }
    });
    
  } catch (error) {
    logger.error('Bulk export error:', error);
    res.status(500).json({
      success: false,
      error: 'Export failed',
      message: error.message
    });
  }
});

module.exports = router;