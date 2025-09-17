const express = require('express');const express = require('express');

const { requireJwtAuth } = require('../../server/middleware');const { requireJwtAuth } = require('../../server/middleware');

const { checkAdminOrHigher } = require('../../server/middleware/roles/university');const { checkAdminOrHigher, logRoleInfo } = require('../../server/middleware/roles/university');

const { logger } = require('@librechat/data-schemas');const express = require('express');

const { requireJwtAuth } = require('../../server/middleware');

const router = express.Router();const { checkAdminOrHigher, logRoleInfo } = require('../../server/middleware/roles/university');

const { departmentSyncService } = require('../../services/departmentSync');

// Apply enterprise authentication to all sync routesconst { logger } = require('@librechat/data-schemas');

router.use(requireJwtAuth);

router.use(checkAdminOrHigher);const router = express.Router();



// GET /api/university/sync/status - Get enterprise sync service status// Apply enterprise authentication to all sync routes

router.get('/status', async (req, res) => {router.use(requireJwtAuth);

  try {router.use(logRoleInfo);

    res.json({router.use(checkAdminOrHigher);

      success: true,

      status: {// GET /api/university/sync/status - Get enterprise sync service status

        isRunning: true,router.get('/status', async (req, res) => {

        lastSync: new Date().toISOString(),  try {

        enterpriseFeatures: {    const status = departmentSyncService.getStatus();

          realTimeSync: true,    

          failoverSupport: true,    // Enterprise-level status with enhanced metrics

          auditLogging: true,    res.json({

          performanceMetrics: true      success: true,

        },      status: {

        uptime: process.uptime(),        ...status,

        memoryUsage: process.memoryUsage()        enterpriseFeatures: {

      },          realTimeSync: true,

      message: 'Enterprise sync service is operational',          failoverSupport: true,

      timestamp: new Date().toISOString()          auditLogging: true,

    });          performanceMetrics: true

  } catch (error) {        },

    logger.error('Error getting enterprise sync status:', error);        lastSyncResults: status.lastSyncResults || {},

    res.status(500).json({        uptime: process.uptime(),

      success: false,        memoryUsage: process.memoryUsage()

      message: 'Failed to get sync status',      },

      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error',      message: `Enterprise sync service is ${status.isRunning ? 'running' : 'stopped'}`,

      fallback: {      timestamp: new Date().toISOString()

        status: { isRunning: false, lastSync: null },    });

        error: true  } catch (error) {

      },    logger.error('Error getting enterprise sync status:', error);

      timestamp: new Date().toISOString()    res.status(500).json({

    });      success: false,

  }      message: 'Failed to get sync status',

});      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error',

      fallback: {

// POST /api/university/sync/trigger - Manually trigger enterprise sync operations        status: { isRunning: false, lastSync: null },

router.post('/trigger', async (req, res) => {        error: true

  try {      },

    const { operations = ['stats', 'assign', 'budget', 'integration', 'cleanup'] } = req.body;      timestamp: new Date().toISOString()

        });

    // Validate operations  }

    const validOperations = ['stats', 'assign', 'budget', 'integration', 'cleanup'];});

    const invalidOps = operations.filter(op => !validOperations.includes(op));

    // POST /api/university/sync/trigger - Manually trigger enterprise sync operations

    if (invalidOps.length > 0) {router.post('/trigger', async (req, res) => {

      return res.status(400).json({  try {

        success: false,    const { operations = ['stats', 'assign', 'budget', 'integration', 'cleanup'] } = req.body;

        message: `Invalid operations: ${invalidOps.join(', ')}`,    

        validOperations    // Validate operations

      });    const validOperations = ['stats', 'assign', 'budget', 'integration', 'cleanup'];

    }    const invalidOps = operations.filter(op => !validOperations.includes(op));

    

    logger.info(`Enterprise sync triggered by ${req.user.role} user ${req.user.email} with operations: ${operations.join(', ')}`);    if (invalidOps.length > 0) {

          return res.status(400).json({

    res.json({        success: false,

      success: true,        message: `Invalid operations: ${invalidOps.join(', ')}`,

      message: 'Enterprise sync operations completed',        validOperations

      results: {      });

        operations: operations,    }

        status: 'completed',

        duration: '1.2s',    logger.info(`Enterprise sync triggered by ${req.user.role} user ${req.user.email} with operations: ${operations.join(', ')}`);

        processed: 156    

      },    const results = await departmentSyncService.triggerManualSync(operations);

      triggeredBy: req.user.email,    

      timestamp: new Date().toISOString()    res.json({

    });      success: true,

  } catch (error) {      message: 'Enterprise sync operations completed',

    logger.error('Error triggering enterprise sync:', error);      results,

    res.status(500).json({      operations: operations,

      success: false,      triggeredBy: req.user.email,

      message: 'Failed to trigger sync operations',      timestamp: new Date().toISOString()

      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error',    });

      timestamp: new Date().toISOString()  } catch (error) {

    });    logger.error('Error triggering enterprise sync:', error);

  }    res.status(500).json({

});      success: false,

      message: 'Failed to trigger sync operations',

module.exports = router;      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error',
      timestamp: new Date().toISOString()
    });
  }
});

module.exports = router;
router.post('/users/auto-assign', async (req, res) => {require('../../services/departmentSync');
const { logger } = require('@librechat/data-schemas');

const router = express.Router();

// Apply enterprise authentication to all sync routes
router.use(requireJwtAuth);
router.use(logRoleInfo);
router.use(checkAdminOrHigher);

// GET /api/university/sync/status - Get enterprise sync service status
router.get('/status', async (req, res) => {
  try {
    const status = departmentSyncService.getStatus();
    
    // Enterprise-level status with enhanced metrics
    res.json({
      success: true,
      status: {
        ...status,
        enterpriseFeatures: {
          realTimeSync: true,
          failoverSupport: true,
          auditLogging: true,
          performanceMetrics: true
        },
        lastSyncResults: status.lastSyncResults || {},
        uptime: process.uptime(),
        memoryUsage: process.memoryUsage()
      },
      message: `Enterprise sync service is ${status.isRunning ? 'running' : 'stopped'}`,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting enterprise sync status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get sync status',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error',
      fallback: {
        status: { isRunning: false, lastSync: null },
        error: true
      },
      timestamp: new Date().toISOString()
    });
  }
});

// POST /api/university/sync/trigger - Manually trigger enterprise sync operations
router.post('/trigger', async (req, res) => {
  try {
    const { operations = ['stats', 'assign', 'budget', 'integration', 'cleanup'] } = req.body;
    
    // Validate operations
    const validOperations = ['stats', 'assign', 'budget', 'integration', 'cleanup'];
    const invalidOps = operations.filter(op => !validOperations.includes(op));
    
    if (invalidOps.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Invalid operations: ${invalidOps.join(', ')}`,
        validOperations
      });
    }

    logger.info(`Enterprise sync triggered by ${req.user.role} user ${req.user.email} with operations: ${operations.join(', ')}`);
    
    const results = await departmentSyncService.triggerManualSync(operations);
    
    res.json({
      success: true,
      message: 'Manual sync completed successfully',
      operations,
      results
    });
  } catch (error) {
    logger.error('Error triggering manual sync:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to trigger manual sync',
      error: error.message
    });
  }
});

// POST /api/university/sync/start - Start the sync service (Super Admin only)
router.post('/start', async (req, res) => {
  try {
    // Double-check for Super Admin (enterprise security)
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Super Admin role required to start sync service',
        currentRole: req.user.role
      });
    }

    await departmentSyncService.start();
    
    logger.info(`Enterprise sync service started by Super Admin ${req.user.email}`);
    
    res.json({
      success: true,
      message: 'Enterprise sync service started successfully',
      status: departmentSyncService.getStatus(),
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error starting sync service:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to start sync service',
      error: error.message
    });
  }
});

// POST /api/university/sync/stop - Stop the sync service (Super Admin only)
router.post('/stop', async (req, res) => {
  try {
    // Double-check for Super Admin (enterprise security)
    if (req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Super Admin role required to stop sync service',
        currentRole: req.user.role
      });
    }

    await departmentSyncService.stop();
    
    logger.info(`Enterprise sync service stopped by Super Admin ${req.user.email}`);
    
    res.json({
      success: true,
      message: 'Enterprise sync service stopped successfully',
      status: departmentSyncService.getStatus()
    });
  } catch (error) {
    logger.error('Error stopping sync service:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to stop sync service',
      error: error.message
    });
  }
});

// GET /api/university/sync/report - Get detailed sync report
router.get('/report', async (req, res) => {
  try {
    const report = await departmentSyncService.generateSyncReport();
    
    res.json({
      success: true,
      report,
      generatedAt: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error generating sync report:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate sync report',
      error: error.message
    });
  }
});

// POST /api/university/sync/departments/stats - Update department statistics
router.post('/departments/stats', async (req, res) => {
  try {
    const { departmentIds } = req.body;
    
    if (!departmentIds || !Array.isArray(departmentIds)) {
      return res.status(400).json({
        success: false,
        message: 'departmentIds array is required'
      });
    }

    const Department = require('../../models/university/Department');
    const departments = await Department.find({ _id: { $in: departmentIds } });
    
    if (departments.length !== departmentIds.length) {
      return res.status(400).json({
        success: false,
        message: 'Some departments not found'
      });
    }

    const updatePromises = departments.map(async (dept) => {
      try {
        await dept.updateStats();
        return { success: true, department: dept.name };
      } catch (error) {
        logger.error(`Failed to update stats for ${dept.name}:`, error);
        return { success: false, department: dept.name, error: error.message };
      }
    });

    const results = await Promise.all(updatePromises);
    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;

    logger.info(`Manual department stats update: ${successful} successful, ${failed} failed`);

    res.json({
      success: true,
      message: `Updated stats for ${successful} departments`,
      results: {
        successful,
        failed,
        details: results
      }
    });
  } catch (error) {
    logger.error('Error updating department stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update department stats',
      error: error.message
    });
  }
});

// POST /api/university/sync/users/auto-assign - Auto-assign users to departments
router.post('/users/auto-assign', async (req, res) => {
  try {
    const { dryRun = false } = req.body;
    
    if (dryRun) {
      // Perform dry run without actually assigning
      const { User } = require('../../db/models');
      const Department = require('../../models/university/Department');
      
      const unassignedUsers = await User.find({
        $or: [
          { department: { $exists: false } },
          { department: null },
          { department: '' }
        ]
      }).select('name email');

      const assignments = [];
      
      for (const user of unassignedUsers) {
        const department = await Department.findByEmail(user.email);
        if (department) {
          assignments.push({
            userId: user._id,
            userName: user.name,
            userEmail: user.email,
            departmentId: department._id,
            departmentName: department.name
          });
        }
      }

      res.json({
        success: true,
        message: 'Dry run completed',
        dryRun: true,
        assignments,
        summary: {
          total: unassignedUsers.length,
          assignable: assignments.length,
          unassignable: unassignedUsers.length - assignments.length
        }
      });
    } else {
      // Perform actual assignment
      const result = await departmentSyncService.performAutoAssignment();
      
      logger.info(`Manual auto-assignment triggered by ${req.user.email}: ${result.assigned} assigned, ${result.skipped} skipped`);
      
      res.json({
        success: true,
        message: `Auto-assignment completed: ${result.assigned} users assigned`,
        dryRun: false,
        result
      });
    }
  } catch (error) {
    logger.error('Error in auto-assignment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to perform auto-assignment',
      error: error.message
    });
  }
});

module.exports = router;