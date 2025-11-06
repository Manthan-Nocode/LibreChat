/**
 * Middleware to require super admin role
 * Protects routes that should only be accessible by super admins
 */
const { logger } = require('@librechat/data-schemas');

const requireSuperAdmin = (req, res, next) => {
  try {
    if (!req.user) {
      logger.warn('[requireSuperAdmin] No user in request');
      return res.status(401).json({ 
        error: 'Authentication required',
        message: 'You must be logged in to access this resource'
      });
    }

    if (!req.user.isSuperAdmin) {
      logger.warn(`[requireSuperAdmin] Access denied for user: ${req.user.email}`);
      return res.status(403).json({ 
        error: 'Forbidden',
        message: 'Super admin privileges required to access this resource'
      });
    }

    logger.debug(`[requireSuperAdmin] Super admin access granted: ${req.user.email}`);
    next();
  } catch (error) {
    logger.error('[requireSuperAdmin] Error checking super admin status:', error);
    return res.status(500).json({ 
      error: 'Internal server error',
      message: 'Failed to verify super admin status'
    });
  }
};

module.exports = requireSuperAdmin;
