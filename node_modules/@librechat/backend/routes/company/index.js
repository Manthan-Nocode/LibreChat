const express = require('express');
const adminRoutes = require('./admin');
const budgetRoutes = require('./budget');
const bulkRoutes = require('./bulk');
const permissionsRoutes = require('./permissions');
const departmentsRoutes = require('./departments');
const analyticsRoutes = require('./analytics');
const reportsRoutes = require('./reports');

const router = express.Router();

// DEBUG: Log all requests to this router
router.use((req, res, next) => {
  console.log(`🔥 [COMPANY ROUTER] ${req.method} ${req.originalUrl} - Path: ${req.path}`);
  next();
});

// Mount budget routes at top level for easy access
router.use('/budgets', budgetRoutes);            // Direct access via /api/company/budgets

// Mount admin routes (including analytics and budgets as sub-routes)
router.use('/admin', adminRoutes);
router.use('/admin/analytics', analyticsRoutes); // Frontend expects /admin/analytics
router.use('/admin/budgets', budgetRoutes);      // Frontend expects /admin/budgets

// Mount top-level routes
router.use('/departments', departmentsRoutes);
router.use('/reports', reportsRoutes);
router.use('/bulk', bulkRoutes);
router.use('/permissions', permissionsRoutes);

// Health check endpoint for enterprise features
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Enterprise platform features operational',
    timestamp: new Date().toISOString(),
    features: {
      admin: 'enabled',
      budget: 'enabled',
      bulk: 'enabled',
      permissions: 'enabled',
      analytics: 'enabled',
      quotas: 'enabled'
    }
  });
});

module.exports = router;