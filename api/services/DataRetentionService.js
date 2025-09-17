const mongoose = require('mongoose');
const { UniversityUsage } = require('../models/university/UniversityUsage');
const { AuditLog } = require('../models/AuditLog');
const { APIUsageLog } = require('../models/APIUsageLog');
const { logger } = require('~/config');

/**
 * Data Retention Service
 * Manages automated data retention policies and cleanup operations
 */
class DataRetentionService {
  constructor() {
    this.retentionPolicies = {
      // Usage data retention policies
      usage: {
        standard: 30 * 24 * 60 * 60, // 30 days in seconds
        extended: 90 * 24 * 60 * 60, // 90 days for departments with special requirements
        archive: 365 * 24 * 60 * 60 // 1 year for archived data
      },
      
      // Audit log retention policies
      audit: {
        low: 90 * 24 * 60 * 60, // 90 days for LOW severity
        medium: 180 * 24 * 60 * 60, // 6 months for MEDIUM severity
        high: 730 * 24 * 60 * 60, // 2 years for HIGH severity
        critical: 2555 * 24 * 60 * 60, // 7 years for CRITICAL severity (compliance)
        investigation: 2555 * 24 * 60 * 60 // 7 years for investigations
      },
      
      // API monitoring retention policies
      api: {
        metrics: 30 * 24 * 60 * 60, // 30 days for general metrics
        errors: 180 * 24 * 60 * 60, // 6 months for error logs
        security: 730 * 24 * 60 * 60 // 2 years for security events
      },
      
      // System cleanup policies
      system: {
        orphanedData: 7 * 24 * 60 * 60, // 7 days for orphaned data
        temporaryFiles: 24 * 60 * 60, // 24 hours for temporary files
        expiredSessions: 24 * 60 * 60, // 24 hours for expired sessions
        cacheData: 1 * 24 * 60 * 60 // 1 day for cache data
      }
    };
    
    this.cleanupHistory = [];
    this.isRunning = false;
  }

  /**
   * Initialize data retention service
   */
  async initialize() {
    try {
      // Set up TTL indexes for automatic expiration
      await this.setupTTLIndexes();
      
      // Schedule regular cleanup tasks
      this.scheduleCleanupTasks();
      
      logger.info('Data retention service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize data retention service:', error);
      throw error;
    }
  }

  /**
   * Set up TTL indexes for automatic data expiration
   */
  async setupTTLIndexes() {
    try {
      // UniversityUsage TTL index (30 days)
      const usageCollection = mongoose.connection.collection('universityusages');
      await usageCollection.createIndex(
        { createdAt: 1 },
        { 
          expireAfterSeconds: this.retentionPolicies.usage.standard,
          name: 'usage_ttl_index',
          background: true
        }
      );

      // APIUsageLog TTL indexes
      const apiCollection = mongoose.connection.collection('apiusagelogs');
      await apiCollection.createIndex(
        { createdAt: 1 },
        { 
          expireAfterSeconds: this.retentionPolicies.api.metrics,
          name: 'api_metrics_ttl_index',
          background: true,
          partialFilterExpression: { success: true }
        }
      );

      await apiCollection.createIndex(
        { createdAt: 1 },
        { 
          expireAfterSeconds: this.retentionPolicies.api.errors,
          name: 'api_errors_ttl_index',
          background: true,
          partialFilterExpression: { success: false }
        }
      );

      // AuditLog TTL indexes
      const auditCollection = mongoose.connection.collection('auditlogs');
      
      // LOW/MEDIUM severity - 90 days
      await auditCollection.createIndex(
        { createdAt: 1 },
        { 
          expireAfterSeconds: this.retentionPolicies.audit.low,
          name: 'audit_low_ttl_index',
          background: true,
          partialFilterExpression: { 
            severity: { $in: ['LOW', 'MEDIUM'] },
            requiresInvestigation: false
          }
        }
      );

      // HIGH severity - 2 years
      await auditCollection.createIndex(
        { createdAt: 1 },
        { 
          expireAfterSeconds: this.retentionPolicies.audit.high,
          name: 'audit_high_ttl_index',
          background: true,
          partialFilterExpression: { 
            severity: 'HIGH',
            requiresInvestigation: false
          }
        }
      );

      // CRITICAL severity and investigations - 7 years
      await auditCollection.createIndex(
        { createdAt: 1 },
        { 
          expireAfterSeconds: this.retentionPolicies.audit.critical,
          name: 'audit_critical_ttl_index',
          background: true,
          partialFilterExpression: { 
            severity: 'CRITICAL'
          }
        }
      );

      await auditCollection.createIndex(
        { createdAt: 1 },
        { 
          expireAfterSeconds: this.retentionPolicies.audit.investigation,
          name: 'audit_investigation_ttl_index',
          background: true,
          partialFilterExpression: { 
            requiresInvestigation: true
          }
        }
      );

      logger.info('TTL indexes created successfully');
    } catch (error) {
      logger.error('Error setting up TTL indexes:', error);
      throw error;
    }
  }

  /**
   * Schedule regular cleanup tasks
   */
  scheduleCleanupTasks() {
    // Daily cleanup at 2 AM
    setInterval(() => {
      this.runDailyCleanup();
    }, 24 * 60 * 60 * 1000);

    // Weekly cleanup on Sunday at 3 AM
    setInterval(() => {
      this.runWeeklyCleanup();
    }, 7 * 24 * 60 * 60 * 1000);

    // Monthly cleanup on the 1st at 4 AM
    setInterval(() => {
      this.runMonthlyCleanup();
    }, 30 * 24 * 60 * 60 * 1000);

    logger.info('Cleanup tasks scheduled');
  }

  /**
   * Run daily cleanup operations
   */
  async runDailyCleanup() {
    if (this.isRunning) {
      logger.warn('Cleanup already in progress, skipping daily cleanup');
      return;
    }

    try {
      this.isRunning = true;
      const startTime = Date.now();
      
      logger.info('Starting daily data cleanup...');

      const results = await Promise.allSettled([
        this.cleanupExpiredSessions(),
        this.cleanupTemporaryFiles(),
        this.cleanupCacheData(),
        this.cleanupOrphanedData()
      ]);

      const duration = Date.now() - startTime;
      
      this.recordCleanupOperation('daily', results, duration);
      
      logger.info('Daily cleanup completed', { duration, results });
    } catch (error) {
      logger.error('Error during daily cleanup:', error);
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Run weekly cleanup operations
   */
  async runWeeklyCleanup() {
    if (this.isRunning) {
      logger.warn('Cleanup already in progress, skipping weekly cleanup');
      return;
    }

    try {
      this.isRunning = true;
      const startTime = Date.now();
      
      logger.info('Starting weekly data cleanup...');

      const results = await Promise.allSettled([
        this.cleanupOldUsageData(),
        this.cleanupApiMetrics(),
        this.cleanupAuditLogs(),
        this.generateRetentionReport()
      ]);

      const duration = Date.now() - startTime;
      
      this.recordCleanupOperation('weekly', results, duration);
      
      logger.info('Weekly cleanup completed', { duration, results });
    } catch (error) {
      logger.error('Error during weekly cleanup:', error);
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Run monthly cleanup operations
   */
  async runMonthlyCleanup() {
    if (this.isRunning) {
      logger.warn('Cleanup already in progress, skipping monthly cleanup');
      return;
    }

    try {
      this.isRunning = true;
      const startTime = Date.now();
      
      logger.info('Starting monthly data cleanup...');

      const results = await Promise.allSettled([
        this.archiveHistoricalData(),
        this.cleanupOldIndexes(),
        this.optimizeDatabase(),
        this.generateComplianceReport()
      ]);

      const duration = Date.now() - startTime;
      
      this.recordCleanupOperation('monthly', results, duration);
      
      logger.info('Monthly cleanup completed', { duration, results });
    } catch (error) {
      logger.error('Error during monthly cleanup:', error);
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Cleanup expired sessions
   */
  async cleanupExpiredSessions() {
    try {
      const cutoffDate = new Date(Date.now() - this.retentionPolicies.system.expiredSessions);
      
      // Clean up session-related data
      const result = await UniversityUsage.deleteMany({
        createdAt: { $lt: cutoffDate },
        // Additional criteria for session cleanup
        sessionId: { $exists: true }
      });

      return {
        operation: 'session_cleanup',
        deletedCount: result.deletedCount,
        cutoffDate
      };
    } catch (error) {
      logger.error('Error cleaning up expired sessions:', error);
      throw error;
    }
  }

  /**
   * Cleanup temporary files
   */
  async cleanupTemporaryFiles() {
    try {
      const cutoffDate = new Date(Date.now() - this.retentionPolicies.system.temporaryFiles);
      
      // This would integrate with your file storage system
      // For now, we'll just log the operation
      return {
        operation: 'temporary_files_cleanup',
        message: 'Temporary files cleanup would be implemented here',
        cutoffDate
      };
    } catch (error) {
      logger.error('Error cleaning up temporary files:', error);
      throw error;
    }
  }

  /**
   * Cleanup cache data
   */
  async cleanupCacheData() {
    try {
      const cutoffDate = new Date(Date.now() - this.retentionPolicies.system.cacheData);
      
      // This would integrate with your cache system
      return {
        operation: 'cache_cleanup',
        message: 'Cache cleanup would be implemented here',
        cutoffDate
      };
    } catch (error) {
      logger.error('Error cleaning up cache data:', error);
      throw error;
    }
  }

  /**
   * Cleanup orphaned data
   */
  async cleanupOrphanedData() {
    try {
      const cutoffDate = new Date(Date.now() - this.retentionPolicies.system.orphanedData);
      
      // Clean up orphaned usage data (no corresponding user)
      const User = require('../../../models/User');
      const orphanedUsage = await UniversityUsage.aggregate([
        {
          $lookup: {
            from: 'users',
            localField: 'userId',
            foreignField: '_id',
            as: 'user'
          }
        },
        {
          $match: {
            user: { $size: 0 },
            createdAt: { $lt: cutoffDate }
          }
        }
      ]);

      if (orphanedUsage.length > 0) {
        const orphanedIds = orphanedUsage.map(doc => doc._id);
        const result = await UniversityUsage.deleteMany({ _id: { $in: orphanedIds } });
        
        return {
          operation: 'orphaned_data_cleanup',
          deletedCount: result.deletedCount,
          orphanedCount: orphanedUsage.length,
          cutoffDate
        };
      }

      return {
        operation: 'orphaned_data_cleanup',
        deletedCount: 0,
        orphanedCount: 0,
        cutoffDate
      };
    } catch (error) {
      logger.error('Error cleaning up orphaned data:', error);
      throw error;
    }
  }

  /**
   * Cleanup old usage data beyond retention period
   */
  async cleanupOldUsageData() {
    try {
      const cutoffDate = new Date(Date.now() - this.retentionPolicies.usage.standard);
      
      const result = await UniversityUsage.deleteMany({
        createdAt: { $lt: cutoffDate }
      });

      return {
        operation: 'old_usage_cleanup',
        deletedCount: result.deletedCount,
        cutoffDate,
        retentionDays: this.retentionPolicies.usage.standard / (24 * 60 * 60)
      };
    } catch (error) {
      logger.error('Error cleaning up old usage data:', error);
      throw error;
    }
  }

  /**
   * Cleanup API metrics
   */
  async cleanupApiMetrics() {
    try {
      const cutoffDate = new Date(Date.now() - this.retentionPolicies.api.metrics);
      
      const result = await APIUsageLog.deleteMany({
        createdAt: { $lt: cutoffDate },
        success: true // Only clean up successful requests
      });

      return {
        operation: 'api_metrics_cleanup',
        deletedCount: result.deletedCount,
        cutoffDate,
        retentionDays: this.retentionPolicies.api.metrics / (24 * 60 * 60)
      };
    } catch (error) {
      logger.error('Error cleaning up API metrics:', error);
      throw error;
    }
  }

  /**
   * Cleanup audit logs based on retention policies
   */
  async cleanupAuditLogs() {
    try {
      const results = [];
      
      // Clean up LOW/MEDIUM severity logs older than 90 days
      const lowCutoff = new Date(Date.now() - this.retentionPolicies.audit.low);
      const lowResult = await AuditLog.deleteMany({
        createdAt: { $lt: lowCutoff },
        severity: { $in: ['LOW', 'MEDIUM'] },
        requiresInvestigation: false
      });
      results.push({ severity: 'LOW/MEDIUM', deleted: lowResult.deletedCount });

      // Clean up HIGH severity logs older than 2 years
      const highCutoff = new Date(Date.now() - this.retentionPolicies.audit.high);
      const highResult = await AuditLog.deleteMany({
        createdAt: { $lt: highCutoff },
        severity: 'HIGH',
        requiresInvestigation: false
      });
      results.push({ severity: 'HIGH', deleted: highResult.deletedCount });

      return {
        operation: 'audit_logs_cleanup',
        results,
        retentionPolicies: {
          low: this.retentionPolicies.audit.low / (24 * 60 * 60),
          high: this.retentionPolicies.audit.high / (24 * 60 * 60)
        }
      };
    } catch (error) {
      logger.error('Error cleaning up audit logs:', error);
      throw error;
    }
  }

  /**
   * Archive historical data
   */
  async archiveHistoricalData() {
    try {
      // This would implement data archiving to cold storage
      // For now, we'll just log the operation
      return {
        operation: 'historical_data_archive',
        message: 'Data archiving would be implemented here',
        timestamp: new Date()
      };
    } catch (error) {
      logger.error('Error archiving historical data:', error);
      throw error;
    }
  }

  /**
   * Cleanup old indexes
   */
  async cleanupOldIndexes() {
    try {
      // This would implement index cleanup based on usage statistics
      return {
        operation: 'old_indexes_cleanup',
        message: 'Index cleanup would be implemented here',
        timestamp: new Date()
      };
    } catch (error) {
      logger.error('Error cleaning up old indexes:', error);
      throw error;
    }
  }

  /**
   * Optimize database
   */
  async optimizeDatabase() {
    try {
      // This would implement database optimization tasks
      return {
        operation: 'database_optimization',
        message: 'Database optimization would be implemented here',
        timestamp: new Date()
      };
    } catch (error) {
      logger.error('Error optimizing database:', error);
      throw error;
    }
  }

  /**
   * Generate retention report
   */
  async generateRetentionReport() {
    try {
      const report = {
        timestamp: new Date(),
        dataCounts: {},
        retentionStatus: {},
        recommendations: []
      };

      // Get current data counts
      report.dataCounts.usage = await UniversityUsage.countDocuments();
      report.dataCounts.audit = await AuditLog.countDocuments();
      report.dataCounts.api = await APIUsageLog ? await APIUsageLog.countDocuments() : 0;

      // Check retention status
      const now = new Date();
      const usageCutoff = new Date(now.getTime() - this.retentionPolicies.usage.standard * 1000);
      const oldUsageCount = await UniversityUsage.countDocuments({ createdAt: { $lt: usageCutoff } });
      
      report.retentionStatus.oldUsageData = oldUsageCount;
      report.retentionStatus.complianceStatus = oldUsageCount === 0 ? 'COMPLIANT' : 'NON_COMPLIANT';

      // Generate recommendations
      if (oldUsageCount > 0) {
        report.recommendations.push({
          type: 'WARNING',
          message: `Found ${oldUsageCount} usage records beyond retention period`,
          action: 'Run immediate cleanup'
        });
      }

      return report;
    } catch (error) {
      logger.error('Error generating retention report:', error);
      throw error;
    }
  }

  /**
   * Generate compliance report
   */
  async generateComplianceReport() {
    try {
      const report = {
        timestamp: new Date(),
        compliance: {
          gdpr: { status: 'COMPLIANT', details: [] },
          hipaa: { status: 'NOT_APPLICABLE', details: [] },
          sox: { status: 'COMPLIANT', details: [] }
        },
        dataRetention: {},
        auditTrail: {}
      };

      // Check GDPR compliance
      const gdprRetention = 30 * 24 * 60 * 60; // 30 days
      const gdprCutoff = new Date(Date.now() - gdprRetention * 1000);
      const gdprViolationCount = await UniversityUsage.countDocuments({ 
        createdAt: { $lt: gdprCutoff } 
      });

      report.compliance.gdpr.status = gdprViolationCount === 0 ? 'COMPLIANT' : 'VIOLATION';
      report.compliance.gdpr.details.push({
        check: 'Data retention period',
        status: gdprViolationCount === 0 ? 'PASS' : 'FAIL',
        details: `Found ${gdprViolationCount} records beyond 30-day retention`
      });

      // Check SOX compliance (audit logs)
      const soxRetention = 7 * 365 * 24 * 60 * 60; // 7 years
      const soxCutoff = new Date(Date.now() - soxRetention * 1000);
      const criticalAuditCount = await AuditLog.countDocuments({
        createdAt: { $lt: soxCutoff },
        severity: 'CRITICAL'
      });

      report.compliance.sox.status = criticalAuditCount === 0 ? 'COMPLIANT' : 'VIOLATION';
      report.compliance.sox.details.push({
        check: 'Critical audit log retention',
        status: criticalAuditCount === 0 ? 'PASS' : 'FAIL',
        details: `Found ${criticalAuditCount} critical audit records beyond 7-year retention`
      });

      return report;
    } catch (error) {
      logger.error('Error generating compliance report:', error);
      throw error;
    }
  }

  /**
   * Record cleanup operation
   */
  recordCleanupOperation(type, results, duration) {
    const operation = {
      type,
      timestamp: new Date(),
      duration,
      results: results.map((result, index) => ({
        status: result.status,
        value: result.status === 'fulfilled' ? result.value : result.reason
      }))
    };

    this.cleanupHistory.push(operation);
    
    // Keep only last 100 operations
    if (this.cleanupHistory.length > 100) {
      this.cleanupHistory = this.cleanupHistory.slice(-100);
    }

    logger.info('Cleanup operation recorded', operation);
  }

  /**
   * Get cleanup history
   */
  getCleanupHistory(limit = 50) {
    return this.cleanupHistory.slice(-limit);
  }

  /**
   * Get retention statistics
   */
  async getRetentionStats() {
    try {
      const now = new Date();
      const stats = {
        currentData: {},
        retentionPolicies: this.retentionPolicies,
        upcomingCleanup: {},
        storageEstimates: {}
      };

      // Current data counts
      stats.currentData.usage = await UniversityUsage.countDocuments();
      stats.currentData.audit = await AuditLog.countDocuments();
      stats.currentData.api = await APIUsageLog ? await APIUsageLog.countDocuments() : 0;

      // Data age distribution
      const usageAgeDistribution = await UniversityUsage.aggregate([
        {
          $group: {
            _id: {
              $cond: {
                if: { $lt: ['$createdAt', new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)] },
                then: 'older_than_7_days',
                else: 'last_7_days'
              }
            },
            count: { $sum: 1 }
          }
        }
      ]);

      stats.currentData.usageAgeDistribution = usageAgeDistribution;

      // Upcoming cleanup estimates
      const nextCleanup = new Date(now.getTime() + 24 * 60 * 60 * 1000); // Tomorrow
      stats.upcomingCleanup.nextRun = nextCleanup;
      stats.upcomingCleanup.estimatedDeletions = {
        usage: await UniversityUsage.countDocuments({
          createdAt: { $lt: new Date(now.getTime() - this.retentionPolicies.usage.standard * 1000) }
        }),
        audit: await AuditLog.countDocuments({
          createdAt: { $lt: new Date(now.getTime() - this.retentionPolicies.audit.low * 1000) },
          severity: { $in: ['LOW', 'MEDIUM'] },
          requiresInvestigation: false
        })
      };

      return stats;
    } catch (error) {
      logger.error('Error getting retention statistics:', error);
      throw error;
    }
  }

  /**
   * Manually trigger cleanup
   */
  async triggerCleanup(type = 'daily') {
    try {
      switch (type) {
        case 'daily':
          return await this.runDailyCleanup();
        case 'weekly':
          return await this.runWeeklyCleanup();
        case 'monthly':
          return await this.runMonthlyCleanup();
        default:
          throw new Error(`Unknown cleanup type: ${type}`);
      }
    } catch (error) {
      logger.error(`Error triggering ${type} cleanup:`, error);
      throw error;
    }
  }
}

// Create singleton instance
const dataRetentionService = new DataRetentionService();

module.exports = dataRetentionService;