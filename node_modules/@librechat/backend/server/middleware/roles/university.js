const { logger } = require('@librechat/data-schemas');
const { SystemRoles } = require('librechat-data-provider');

/**
 * Enterprise corporate role hierarchy middleware
 * Implements proper role checks for enterprise admin features
 */

const ROLE_HIERARCHY = {
  [SystemRoles.SUPER_ADMIN]: 5,
  [SystemRoles.ADMIN]: 4,
  [SystemRoles.C_LEVEL]: 3,
  [SystemRoles.MANAGER]: 2,
  [SystemRoles.EMPLOYEE]: 1
};

/**
 * Check if user has a specific role or higher
 * @param {string} requiredRole - Minimum role required
 * @returns {Function} Express middleware
 */
const checkRoleOrHigher = (requiredRole) => {
  return (req, res, next) => {
    try {
      const userRole = req.user?.role;
      const requiredLevel = ROLE_HIERARCHY[requiredRole] || 0;
      const userLevel = ROLE_HIERARCHY[userRole] || 0;

      if (userLevel >= requiredLevel) {
        logger.info(`✅ Role check passed: ${userRole} >= ${requiredRole}`);
        return next();
      }

      logger.warn(`❌ Role check failed: ${userRole} < ${requiredRole} for user ${req.user?.email}`);
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
        message: `Role '${requiredRole}' or higher required. Current role: '${userRole}'`,
        required_role: requiredRole,
        current_role: userRole
      });
    } catch (error) {
      logger.error('Role check middleware error:', error);
      return res.status(500).json({
        success: false,
        error: 'Role validation failed',
        message: 'Internal server error during role check'
      });
    }
  };
};

/**
 * Super Admin only access
 */
const checkSuperAdmin = checkRoleOrHigher(SystemRoles.SUPER_ADMIN);

/**
 * Admin or higher (SUPER_ADMIN, ADMIN)
 */
const checkAdminOrHigher = checkRoleOrHigher(SystemRoles.ADMIN);

/**
 * Manager or higher (SUPER_ADMIN, ADMIN, C_LEVEL, MANAGER)
 */  
const checkManagerOrHigher = checkRoleOrHigher(SystemRoles.MANAGER);

/**
 * Employee or higher (all authenticated roles)
 */
const checkEmployeeOrHigher = checkRoleOrHigher(SystemRoles.EMPLOYEE);

/**
 * Bulk operations - Super Admin only
 */
const checkBulkOperations = (req, res, next) => {
  const userRole = req.user?.role;
  
  if (userRole !== SystemRoles.SUPER_ADMIN) {
    logger.warn(`❌ Bulk operations denied for role: ${userRole}`);
    return res.status(403).json({
      success: false,
      error: 'Bulk operations restricted',
      message: 'Only Super Admins can perform bulk operations',
      current_role: userRole
    });
  }
  
  logger.info(`✅ Bulk operations authorized for Super Admin: ${req.user?.email}`);
  next();
};

/**
 * Log role hierarchy for debugging
 */
const logRoleInfo = (req, res, next) => {
  logger.info(`🔍 Role Check - User: ${req.user?.email}, Role: ${req.user?.role}, Path: ${req.path}`);
  next();
};

module.exports = {
  checkSuperAdmin,
  checkAdminOrHigher,
  checkManagerOrHigher,      // Updated from checkFacultyOrHigher
  checkEmployeeOrHigher,     // Updated from checkStudentOrHigher
  checkBulkOperations,
  checkRoleOrHigher,
  logRoleInfo,
  ROLE_HIERARCHY,
  // Backward compatibility aliases (deprecated)
  checkFacultyOrHigher: checkManagerOrHigher,
  checkStudentOrHigher: checkEmployeeOrHigher
};