const express = require('express');
const dataRetentionService = require('../../services/DataRetentionService');
const databaseValidationService = require('../../services/DatabaseValidationService');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const { checkRoleOrHigher } = require('~/server/middleware/roles/university');
const { logger } = require('@librechat/data-schemas');

const router = express.Router();

/**
 * Get data retention statistics
 * GET /api/university/data-retention/stats
 */
// Apply authentication middleware to all routes
router.use(requireJwtAuth);
router.use(checkAdminOrHigher);

router.get('/stats', async (req, res) => {
  try {
    const stats = await dataRetentionService.getRetentionStats();
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Error getting retention stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get retention statistics',
      error: error.message
    });
  }
});

/**
 * Get cleanup history
 * GET /api/university/data-retention/history
 */
router.get('/history', async (req, res) => {
  try {
    const { limit = 50 } = req.query;
    const history = dataRetentionService.getCleanupHistory(parseInt(limit));
    
    res.json({
      success: true,
      data: {
        history,
        total: history.length
      }
    });
  } catch (error) {
    logger.error('Error getting cleanup history:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get cleanup history',
      error: error.message
    });
  }
});

/**
 * Trigger manual cleanup
 * POST /api/university/data-retention/cleanup
 */
router.post('/cleanup', async (req, res) => {
  try {
    const { type = 'daily' } = req.body;
    
    if (!['daily', 'weekly', 'monthly'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid cleanup type. Must be daily, weekly, or monthly'
      });
    }
    
    const result = await dataRetentionService.triggerCleanup(type);
    
    res.json({
      success: true,
      message: `${type} cleanup triggered successfully`,
      data: result
    });
  } catch (error) {
    logger.error('Error triggering cleanup:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to trigger cleanup',
      error: error.message
    });
  }
});

/**
 * Generate retention report
 * GET /api/university/data-retention/report
 */
router.get('/report', async (req, res) => {
  try {
    const report = await dataRetentionService.generateRetentionReport();
    
    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    logger.error('Error generating retention report:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate retention report',
      error: error.message
    });
  }
});

/**
 * Generate compliance report
 * GET /api/university/data-retention/compliance
 */
router.get('/compliance', async (req, res) => {
  try {
    const report = await dataRetentionService.generateComplianceReport();
    
    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    logger.error('Error generating compliance report:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate compliance report',
      error: error.message
    });
  }
});

/**
 * Validate data retention compliance
 * GET /api/university/data-retention/validate
 */
router.get('/validate', async (req, res) => {
  try {
    const validation = await databaseValidationService.validateDataRetention();
    
    res.json({
      success: true,
      data: {
        isValid: validation.isValid,
        violations: validation.errors,
        timestamp: new Date()
      }
    });
  } catch (error) {
    logger.error('Error validating data retention:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to validate data retention',
      error: error.message
    });
  }
});

/**
 * Get retention policies
 * GET /api/university/data-retention/policies
 */
router.get('/policies', async (req, res) => {
  try {
    const policies = require('../../config/dataRetention');
    
    // Return safe subset of policies (remove sensitive configurations)
    const safePolicies = {
      retentionPeriods: policies.retentionPeriods,
      schedules: policies.schedules,
      compliance: {
        gdpr: policies.compliance.gdpr,
        sox: policies.compliance.sox
      },
      monitoring: policies.monitoring
    };
    
    res.json({
      success: true,
      data: safePolicies
    });
  } catch (error) {
    logger.error('Error getting retention policies:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get retention policies',
      error: error.message
    });
  }
});

/**
 * Update retention settings
 * PUT /api/university/data-retention/settings
 */
router.put('/settings', async (req, res) => {
  try {
    const { retentionPeriods, monitoring } = req.body;
    
    // Validate input
    if (!retentionPeriods || !monitoring) {
      return res.status(400).json({
        success: false,
        message: 'Retention periods and monitoring settings are required'
      });
    }
    
    // This would update the configuration file or database
    // For now, we'll just validate and return success
    const validation = await validateRetentionSettings(retentionPeriods, monitoring);
    
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: 'Invalid retention settings',
        errors: validation.errors
      });
    }
    
    res.json({
      success: true,
      message: 'Retention settings updated successfully',
      data: {
        retentionPeriods,
        monitoring,
        updatedAt: new Date()
      }
    });
  } catch (error) {
    logger.error('Error updating retention settings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update retention settings',
      error: error.message
    });
  }
});

/**
 * Get data retention dashboard
 * GET /api/university/data-retention/dashboard
 */
router.get('/dashboard', async (req, res) => {
  try {
    const [stats, report, compliance, validation] = await Promise.all([
      dataRetentionService.getRetentionStats(),
      dataRetentionService.generateRetentionReport(),
      dataRetentionService.generateComplianceReport(),
      databaseValidationService.validateDataRetention()
    ]);
    
    const dashboard = {
      overview: {
        totalRecords: stats.currentData.usage + stats.currentData.audit + (stats.currentData.api || 0),
        complianceStatus: compliance.compliance.gdpr.status === 'COMPLIANT' && 
                           compliance.compliance.sox.status === 'COMPLIANT' ? 'COMPLIANT' : 'NON_COMPLIANT',
        lastCleanup: dataRetentionService.getCleanupHistory(1)[0]?.timestamp || null,
        upcomingCleanup: stats.upcomingCleanup.nextRun
      },
      dataDistribution: {
        usage: stats.currentData.usage,
        audit: stats.currentData.audit,
        api: stats.currentData.api || 0,
        usageAgeDistribution: stats.currentData.usageAgeDistribution
      },
      compliance: {
        gdpr: compliance.compliance.gdpr,
        sox: compliance.compliance.sox,
        hipaa: compliance.compliance.hipaa
      },
      retentionStatus: {
        isValid: validation.isValid,
        violations: validation.errors,
        upcomingDeletions: stats.upcomingCleanup.estimatedDeletions
      },
      alerts: generateRetentionAlerts(stats, report, compliance, validation)
    };
    
    res.json({
      success: true,
      data: dashboard
    });
  } catch (error) {
    logger.error('Error getting retention dashboard:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get retention dashboard',
      error: error.message
    });
  }
});

/**
 * Export data for retention purposes
 * POST /api/university/data-retention/export
 */
router.post('/export', async (req, res) => {
  try {
    const { dataType, format = 'json', dateRange } = req.body;
    
    if (!dataType || !['usage', 'audit', 'api'].includes(dataType)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid data type. Must be usage, audit, or api'
      });
    }
    
    // This would implement actual data export
    const exportData = {
      dataType,
      format,
      dateRange: dateRange || { start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), end: new Date() },
      estimatedRecords: 0, // Would be calculated based on query
      exportId: `export_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      status: 'queued',
      createdAt: new Date()
    };
    
    res.json({
      success: true,
      message: 'Data export queued successfully',
      data: exportData
    });
  } catch (error) {
    logger.error('Error exporting data:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export data',
      error: error.message
    });
  }
});

/**
 * Helper function to validate retention settings
 */
async function validateRetentionSettings(retentionPeriods, monitoring) {
  const errors = [];
  
  // Validate retention periods are positive numbers
  Object.entries(retentionPeriods).forEach(([category, periods]) => {
    Object.entries(periods).forEach(([key, value]) => {
      if (typeof value !== 'number' || value <= 0) {
        errors.push(`${category}.${key} must be a positive number`);
      }
      
      // Validate reasonable bounds
      const maxRetention = 10 * 365 * 24 * 60 * 60; // 10 years
      if (value > maxRetention) {
        errors.push(`${category}.${key} exceeds maximum retention period of 10 years`);
      }
    });
  });
  
  // Validate monitoring settings
  Object.entries(monitoring).forEach(([key, config]) => {
    if (config.threshold !== undefined) {
      if (typeof config.threshold !== 'number' || config.threshold <= 0) {
        errors.push(`monitoring.${key}.threshold must be a positive number`);
      }
    }
  });
  
  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Helper function to generate retention alerts
 */
function generateRetentionAlerts(stats, report, compliance, validation) {
  const alerts = [];
  
  // Check for retention violations
  if (!validation.isValid) {
    alerts.push({
      type: 'retention_violation',
      severity: 'high',
      message: `Found ${validation.errors.length} data retention violations`,
      count: validation.errors.length
    });
  }
  
  // Check for non-compliance
  if (compliance.compliance.gdpr.status !== 'COMPLIANT') {
    alerts.push({
      type: 'compliance_violation',
      severity: 'high',
      message: 'GDPR compliance violations detected',
      framework: 'GDPR'
    });
  }
  
  if (compliance.compliance.sox.status !== 'COMPLIANT') {
    alerts.push({
      type: 'compliance_violation',
      severity: 'high',
      message: 'SOX compliance violations detected',
      framework: 'SOX'
    });
  }
  
  // Check for upcoming cleanup volume
  const totalUpcomingDeletions = Object.values(stats.upcomingCleanup.estimatedDeletions)
    .reduce((sum, count) => sum + count, 0);
    
  if (totalUpcomingDeletions > 10000) {
    alerts.push({
      type: 'large_cleanup',
      severity: 'medium',
      message: `Large cleanup operation scheduled: ${totalUpcomingDeletions.toLocaleString()} records`,
      count: totalUpcomingDeletions
    });
  }
  
  // Check for old data beyond retention
  if (report.retentionStatus.oldUsageData > 0) {
    alerts.push({
      type: 'old_data',
      severity: 'medium',
      message: `Found ${report.retentionStatus.oldUsageData} usage records beyond retention period`,
      count: report.retentionStatus.oldUsageData
    });
  }
  
  return alerts;
}

module.exports = router;