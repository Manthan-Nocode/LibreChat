const { logger } = require('@librechat/data-schemas');
const { SystemRoles } = require('librechat-data-provider');
const requireJwtAuth = require('./requireJwtAuth');
const { checkAdminOrHigher, checkSuperAdmin } = require('./roles/university');

/**
 * Admin Authentication Middleware
 * Combines JWT authentication with admin role validation
 */
const requireAdminAuth = [requireJwtAuth, checkAdminOrHigher];

/**
 * Super Admin Authentication Middleware
 * Combines JWT authentication with super admin role validation
 */
const requireSuperAdminAuth = [requireJwtAuth, checkSuperAdmin];

module.exports = {
  requireAdminAuth,
  requireSuperAdminAuth
};