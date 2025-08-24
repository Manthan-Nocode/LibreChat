const express = require('express');
const adminRoutes = require('./admin');
const budgetRoutes = require('./budget');
const bulkRoutes = require('./bulk');
const permissionsRoutes = require('./permissions');

const router = express.Router();

// Mount admin routes
router.use('/admin', adminRoutes);

// Mount budget routes  
router.use('/budget', budgetRoutes);

// Mount bulk operations routes
router.use('/bulk', bulkRoutes);

// Mount permission management routes (Super Admin only)
router.use('/permissions', permissionsRoutes);

// Health check endpoint for university features
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'University AI features are operational',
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