const express = require('express');
const adminRoutes = require('./admin');
const budgetRoutes = require('./budget');
const bulkRoutes = require('./bulk');
const permissionsRoutes = require('./permissions');
const parametersPermissionsRoutes = require('./parametersPermissions');
const departmentRoutes = require('./departments');
const syncRoutes = require('./sync');
const apiMonitoringRoutes = require('./apiMonitoring');
const userRoutes = require('./users');
const analyticsRoutes = require('./analytics');
const dataRetentionRoutes = require('./dataRetention');
const websocketRoutes = require('./websocket');
const roomSecurityRoutes = require('./roomSecurity');
const errorRoutes = require('./errors');
const performanceRoutes = require('./performance');
const databaseRoutes = require('./database');
const databaseOptimizationRoutes = require('./databaseOptimization');

const router = express.Router();

// Mount admin routes
router.use('/admin', adminRoutes);

// Mount budget routes  
router.use('/budget', budgetRoutes);

// Mount bulk operations routes
router.use('/bulk', bulkRoutes);

// Mount permission management routes (Super Admin only)
router.use('/permissions', permissionsRoutes);

// Mount parameters permission management routes
router.use('/parameters/permissions', parametersPermissionsRoutes);

// Mount department management routes
router.use('/departments', departmentRoutes);

// Mount synchronization routes
router.use('/sync', syncRoutes);

// Mount API monitoring routes
router.use('/api-monitoring', apiMonitoringRoutes);

// Mount user management routes
router.use('/users', userRoutes);

// Mount analytics routes
router.use('/analytics', analyticsRoutes);

// Mount data retention routes
router.use('/data-retention', dataRetentionRoutes);

// Mount WebSocket security routes
router.use('/websocket', websocketRoutes);

// Mount room security routes
router.use('/room-security', roomSecurityRoutes);

// Mount error management routes
router.use('/errors', errorRoutes);

// Mount performance monitoring routes
router.use('/performance', performanceRoutes);

// Mount database optimization routes
router.use('/performance/database', databaseRoutes);
router.use('/database/optimization', databaseOptimizationRoutes);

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
      parametersPermissions: 'enabled',
      departments: 'enabled',
      analytics: 'enabled',
      quotas: 'enabled',
      apiMonitoring: 'enabled',
      userManagement: 'enabled',
      realTimeAnalytics: 'enabled',
      dataRetention: 'enabled',
      websocketSecurity: 'enabled',
      databaseOptimization: 'enabled'
    }
  });
});

module.exports = router;