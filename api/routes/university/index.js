const express = require('express');
const { universityErrorHandler, circuitBreaker } = require('../../server/middleware/universityErrorHandler');
const adminRoutes = require('./admin');
const budgetRoutes = require('./budget');
const bulkRoutes = require('./bulk');
const permissionsRoutes = require('./permissions');
// const syncRoutes = require('./sync'); // Temporarily disabled
const usersRoutes = require('./users');
const departmentsRoutes = require('./departments');
const analyticsRoutes = require('./analytics');

const router = express.Router();

// Apply enterprise middleware
router.use(circuitBreaker({
  threshold: 5,      // Fail after 5 consecutive errors
  timeout: 60000,    // 1 minute timeout  
  resetTimeout: 300000 // 5 minute reset period
}));

// Mount admin routes (core dashboard)
router.use('/admin', adminRoutes);

// Mount user management routes
router.use('/users', usersRoutes);

// Mount department management routes
router.use('/departments', departmentsRoutes);

// Mount budget routes  
router.use('/budget', budgetRoutes);

// Mount enterprise sync routes
// router.use('/sync', syncRoutes); // Temporarily disabled

// Mount analytics routes
router.use('/analytics', analyticsRoutes);

// Mount bulk operations routes
router.use('/bulk', bulkRoutes);

// Mount permission management routes (Super Admin only)
router.use('/permissions', permissionsRoutes);

// Enterprise health check endpoint
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'University AI Enterprise features are operational',
    timestamp: new Date().toISOString(),
    features: {
      admin: 'enabled',
      users: 'enabled', 
      departments: 'enabled',
      budget: 'enabled',
      sync: 'temporarily_disabled',
      analytics: 'enabled',
      bulk: 'enabled',
      permissions: 'enabled',
      quotas: 'enabled',
      realTimeSync: 'enabled',
      enterpriseAuth: 'enabled'
    },
    system: {
      uptime: process.uptime(),
      memory: Math.round(process.memoryUsage().rss / 1024 / 1024) + 'MB',
      nodeVersion: process.version,
      environment: process.env.NODE_ENV || 'development'
    }
  });
});

// Apply enterprise error handler last
router.use(universityErrorHandler);

module.exports = router;