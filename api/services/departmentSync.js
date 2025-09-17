const cron = require('node-cron');
const Department = require('../models/university/Department');
const { UniversityUsage, UniversityBudget, UniversityHelpers } = require('../models/university');
const { User } = require('../db/models');
const { departmentBudgetIntegration } = require('./departmentBudgetIntegration');
const { calculateAllocations, TOKEN_LIMITS } = require('../constants/budgetAllocations');
const { logger } = require('@librechat/data-schemas');

class DepartmentSyncService {
  constructor() {
    this.isRunning = false;
    this.syncJob = null;
    this.statsUpdateJob = null;
    this.autoAssignJob = null;
  }

  /**
   * Start the department synchronization service
   */
  async start() {
    if (this.isRunning) {
      logger.info('Department sync service is already running');
      return;
    }

    this.isRunning = true;
    logger.info('🔄 Starting Department Synchronization Service...');

    try {
      // Update department statistics every 15 minutes
      this.statsUpdateJob = cron.schedule('*/15 * * * *', async () => {
        try {
          await this.updateAllDepartmentStats();
        } catch (error) {
          logger.error('Stats update job failed:', error);
        }
      }, { scheduled: false });

      // Auto-assign users based on email patterns every hour
      this.autoAssignJob = cron.schedule('0 * * * *', async () => {
        try {
          await this.performAutoAssignment();
        } catch (error) {
          logger.error('Auto-assignment job failed:', error);
        }
      }, { scheduled: false });

      // Comprehensive sync every 4 hours
      this.syncJob = cron.schedule('0 */4 * * *', async () => {
        try {
          await this.performComprehensiveSync();
        } catch (error) {
          logger.error('Comprehensive sync job failed:', error);
        }
      }, { scheduled: false });

      // Start all jobs
      this.statsUpdateJob.start();
      this.autoAssignJob.start();
      this.syncJob.start();

      // Run initial sync with error handling
      await this.performInitialSync();

      logger.info('✅ Department Synchronization Service started successfully');
    } catch (error) {
      logger.error('❌ Failed to start Department Synchronization Service:', error);
      this.isRunning = false;
      throw error;
    }
  }

  /**
   * Stop the department synchronization service
   */
  async stop() {
    if (!this.isRunning) {
      logger.info('Department sync service is not running');
      return;
    }

    this.isRunning = false;
    logger.info('⏹️ Stopping Department Synchronization Service...');

    if (this.statsUpdateJob) this.statsUpdateJob.destroy();
    if (this.autoAssignJob) this.autoAssignJob.destroy();
    if (this.syncJob) this.syncJob.destroy();

    logger.info('✅ Department Synchronization Service stopped');
  }

  /**
   * Perform initial synchronization on service start
   */
  async performInitialSync() {
    try {
      logger.info('🚀 Performing initial department synchronization...');
      
      await Promise.all([
        this.updateAllDepartmentStats(),
        this.performAutoAssignment(),
        this.syncBudgetData(),
        this.ensureBudgetIntegration(),
        this.cleanupOrphanedData()
      ]);

      logger.info('✅ Initial department synchronization completed');
    } catch (error) {
      logger.error('❌ Initial department synchronization failed:', error);
    }
  }

  /**
   * Update statistics for all active departments
   */
  async updateAllDepartmentStats() {
    try {
      const startTime = Date.now();
      const departments = await Department.find({ status: 'active' });
      
      logger.info(`📊 Updating statistics for ${departments.length} departments...`);

      const updatePromises = departments.map(async (dept) => {
        try {
          await dept.updateStats();
          return { success: true, department: dept.name };
        } catch (error) {
          logger.error(`Failed to update stats for ${dept.name}:`, error);
          return { success: false, department: dept.name, error: error.message };
        }
      });

      const results = await Promise.allSettled(updatePromises);
      const successful = results.filter(r => r.status === 'fulfilled' && r.value.success).length;
      const failed = results.length - successful;

      const duration = Date.now() - startTime;
      logger.info(`📊 Department stats update completed: ${successful} successful, ${failed} failed (${duration}ms)`);

      return { successful, failed, duration };
    } catch (error) {
      logger.error('❌ Failed to update department statistics:', error);
      throw error;
    }
  }

  /**
   * Perform auto-assignment of users to departments
   */
  async performAutoAssignment() {
    try {
      const startTime = Date.now();
      
      // Find users without department assignments
      const unassignedUsers = await User.find({
        $or: [
          { department: { $exists: false } },
          { department: null },
          { department: '' }
        ]
      }).select('name email');

      if (unassignedUsers.length === 0) {
        logger.info('👥 No unassigned users found for auto-assignment');
        return { assigned: 0, skipped: 0 };
      }

      logger.info(`👥 Auto-assigning ${unassignedUsers.length} users to departments...`);

      let assigned = 0;
      let skipped = 0;

      for (const user of unassignedUsers) {
        try {
          const department = await Department.findByEmail(user.email);
          
          if (department) {
            user.department = department.name;
            await user.save();
            assigned++;
            logger.debug(`Assigned ${user.name} (${user.email}) to ${department.name}`);
          } else {
            skipped++;
            logger.debug(`No matching department found for ${user.email}`);
          }
        } catch (error) {
          logger.error(`Failed to auto-assign user ${user.email}:`, error);
          skipped++;
        }
      }

      const duration = Date.now() - startTime;
      logger.info(`👥 Auto-assignment completed: ${assigned} assigned, ${skipped} skipped (${duration}ms)`);

      // Update affected department stats
      if (assigned > 0) {
        await this.updateAllDepartmentStats();
      }

      return { assigned, skipped, duration };
    } catch (error) {
      logger.error('❌ Failed to perform auto-assignment:', error);
      throw error;
    }
  }

  /**
   * Ensure budget integration is working properly
   */
  async ensureBudgetIntegration() {
    try {
      const startTime = Date.now();
      logger.info('🔗 Ensuring department-budget integration...');

      const result = await departmentBudgetIntegration.ensureBudgetsExist();

      const duration = Date.now() - startTime;
      logger.info(`🔗 Budget integration check completed: ${result.created} budgets created, ${result.skipped} already existed (${duration}ms)`);

      return result;
    } catch (error) {
      logger.error('❌ Failed to ensure budget integration:', error);
      throw error;
    }
  }

  /**
   * Sync budget data with department changes
   */
  async syncBudgetData() {
    try {
      const startTime = Date.now();
      logger.info('💰 Synchronizing budget data with departments...');

      // Get all departments
      const departments = await Department.find({ status: 'active' });
      let budgetsCreated = 0;
      let budgetsUpdated = 0;

      for (const dept of departments) {
        try {
          // Check if department has current budget
          const currentBudget = await UniversityBudget.getCurrentBudget(dept.name);
          
          if (!currentBudget) {
            // Create budget for current month
            const now = new Date();
            const budget = new UniversityBudget({
              department: dept.name,
              budgetPeriod: 'monthly',
              period: {
                start: new Date(now.getFullYear(), now.getMonth(), 1),
                end: new Date(now.getFullYear(), now.getMonth() + 1, 0),
                month: now.getMonth() + 1,
                year: now.getFullYear()
              },
              allocations: calculateAllocations(dept.settings.defaultBudget),
              spent: { total: 0, premium: 0, costOptimized: 0 },
              limits: {
                userCount: dept.stats.userCount,
                requestsPerUser: dept.settings.defaultDailyAPILimit,
                tokensPerUser: Math.min(TOKEN_LIMITS.MAX_TOKENS_PER_USER, 
                                  Math.floor(dept.settings.defaultMonthlyAPILimit * 1000 / 30))
              },
              status: 'active',
              createdBy: dept.createdBy
            });
            
            await budget.save();
            budgetsCreated++;
            logger.debug(`Created budget for department: ${dept.name}`);
          } else {
            // Update existing budget limits based on department settings
            let updated = false;
            
            if (currentBudget.limits.requestsPerUser !== dept.settings.defaultDailyAPILimit) {
              currentBudget.limits.requestsPerUser = dept.settings.defaultDailyAPILimit;
              updated = true;
            }
            
            if (currentBudget.limits.userCount !== dept.stats.userCount) {
              currentBudget.limits.userCount = dept.stats.userCount;
              updated = true;
            }
            
            if (updated) {
              await currentBudget.save();
              budgetsUpdated++;
              logger.debug(`Updated budget for department: ${dept.name}`);
            }
          }
        } catch (error) {
          logger.error(`Failed to sync budget for department ${dept.name}:`, error);
        }
      }

      const duration = Date.now() - startTime;
      logger.info(`💰 Budget sync completed: ${budgetsCreated} created, ${budgetsUpdated} updated (${duration}ms)`);

      return { budgetsCreated, budgetsUpdated, duration };
    } catch (error) {
      logger.error('❌ Failed to sync budget data:', error);
      throw error;
    }
  }

  /**
   * Clean up orphaned data and fix inconsistencies
   */
  async cleanupOrphanedData() {
    try {
      const startTime = Date.now();
      logger.info('🧹 Cleaning up orphaned data...');

      // Fix usage records with invalid department references
      const validDepartments = await Department.distinct('name');
      
      const orphanedUsage = await UniversityUsage.find({
        department: { $nin: validDepartments }
      });

      let usageFixed = 0;
      for (const usage of orphanedUsage) {
        try {
          const user = await User.findById(usage.userId);
          if (user && user.department && validDepartments.includes(user.department)) {
            usage.department = user.department;
            await usage.save();
            usageFixed++;
          }
        } catch (error) {
          logger.error(`Failed to fix usage record ${usage._id}:`, error);
        }
      }

      // Fix budget records with invalid department references
      const orphanedBudgets = await UniversityBudget.find({
        department: { $nin: validDepartments },
        status: { $ne: 'archived' }
      });

      let budgetsArchived = 0;
      for (const budget of orphanedBudgets) {
        try {
          // Fix allocation inconsistencies before archiving
          if (!budget.allocations.emergency && budget.allocations.emergency !== 0) {
            budget.allocations.emergency = 0;
          }

          // Ensure total is consistent
          const calculatedTotal = budget.allocations.premium + budget.allocations.costOptimized + budget.allocations.emergency;
          budget.allocations.total = calculatedTotal;

          budget.status = 'archived';
          await budget.save();
          budgetsArchived++;
        } catch (error) {
          logger.error(`Failed to archive orphaned budget ${budget._id}:`, error);
        }
      }

      const duration = Date.now() - startTime;
      logger.info(`🧹 Cleanup completed: ${usageFixed} usage records fixed, ${budgetsArchived} budgets archived (${duration}ms)`);

      return { usageFixed, budgetsArchived, duration };
    } catch (error) {
      logger.error('❌ Failed to cleanup orphaned data:', error);
      throw error;
    }
  }

  /**
   * Perform comprehensive sync (runs less frequently)
   */
  async performComprehensiveSync() {
    try {
      logger.info('🔄 Performing comprehensive department synchronization...');
      const startTime = Date.now();

      const results = await Promise.allSettled([
        this.updateAllDepartmentStats(),
        this.performAutoAssignment(),
        this.syncBudgetData(),
        this.ensureBudgetIntegration(),
        this.cleanupOrphanedData(),
        this.generateSyncReport()
      ]);

      const duration = Date.now() - startTime;
      const successful = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;

      logger.info(`🔄 Comprehensive sync completed: ${successful} operations successful, ${failed} failed (${duration}ms)`);

      // Log any failures
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          logger.error(`Sync operation ${index + 1} failed:`, result.reason);
        }
      });

      return { successful, failed, duration, results };
    } catch (error) {
      logger.error('❌ Comprehensive sync failed:', error);
      throw error;
    }
  }

  /**
   * Generate and log synchronization report
   */
  async generateSyncReport() {
    try {
      const departments = await Department.find().sort({ name: 1 });
      const totalUsers = await User.countDocuments();
      const usersWithDepartments = await User.countDocuments({
        department: { $exists: true, $ne: null, $ne: '' }
      });
      const unassignedUsers = totalUsers - usersWithDepartments;

      const totalUsage = await UniversityUsage.countDocuments();
      const thisMonth = new Date();
      thisMonth.setDate(1);
      thisMonth.setHours(0, 0, 0, 0);
      
      const monthlyUsage = await UniversityUsage.countDocuments({
        requestTime: { $gte: thisMonth }
      });

      const activeBudgets = await UniversityBudget.countDocuments({ status: 'active' });

      logger.info('📋 DEPARTMENT SYNC REPORT');
      logger.info(`📚 Total Departments: ${departments.length}`);
      logger.info(`👥 Total Users: ${totalUsers} (${usersWithDepartments} assigned, ${unassignedUsers} unassigned)`);
      logger.info(`📊 Usage Records: ${totalUsage} total, ${monthlyUsage} this month`);
      logger.info(`💰 Active Budgets: ${activeBudgets}`);
      
      logger.info('📈 Department Details:');
      for (const dept of departments) {
        logger.info(`  ${dept.name} (${dept.code}): ${dept.stats.userCount} users, ${dept.stats.totalAPICallsThisMonth} API calls, $${dept.stats.totalCostThisMonth.toFixed(2)} cost`);
      }

      return {
        departments: departments.length,
        totalUsers,
        usersWithDepartments,
        unassignedUsers,
        totalUsage,
        monthlyUsage,
        activeBudgets
      };
    } catch (error) {
      logger.error('❌ Failed to generate sync report:', error);
      throw error;
    }
  }

  /**
   * Manually trigger sync operations
   */
  async triggerManualSync(operations = ['stats', 'assign', 'budget', 'integration', 'cleanup']) {
    try {
      logger.info('🔧 Manual sync triggered:', operations);
      const results = {};

      if (operations.includes('stats')) {
        results.stats = await this.updateAllDepartmentStats();
      }

      if (operations.includes('assign')) {
        results.assign = await this.performAutoAssignment();
      }

      if (operations.includes('budget')) {
        results.budget = await this.syncBudgetData();
      }

      if (operations.includes('integration')) {
        results.integration = await this.ensureBudgetIntegration();
      }

      if (operations.includes('cleanup')) {
        results.cleanup = await this.cleanupOrphanedData();
      }

      logger.info('✅ Manual sync completed:', results);
      return results;
    } catch (error) {
      logger.error('❌ Manual sync failed:', error);
      throw error;
    }
  }

  /**
   * Get service status
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      jobs: {
        statsUpdate: this.statsUpdateJob ? 'running' : 'stopped',
        autoAssign: this.autoAssignJob ? 'running' : 'stopped',
        comprehensiveSync: this.syncJob ? 'running' : 'stopped'
      },
      nextRun: {
        statsUpdate: this.statsUpdateJob?.nextDate()?.toISOString(),
        autoAssign: this.autoAssignJob?.nextDate()?.toISOString(),
        comprehensiveSync: this.syncJob?.nextDate()?.toISOString()
      }
    };
  }
}

// Export singleton instance
const departmentSyncService = new DepartmentSyncService();

module.exports = {
  DepartmentSyncService,
  departmentSyncService
};