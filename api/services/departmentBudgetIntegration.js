const Department = require('../models/university/Department');
const { UniversityBudget } = require('../models/university');
const { calculateAllocations, validateAllocations, TOKEN_LIMITS } = require('../constants/budgetAllocations');
const { logger } = require('@librechat/data-schemas');

/**
 * Integration service to synchronize Department Management with existing Budget system
 * Ensures seamless operation between new department features and existing budget tracking
 */
class DepartmentBudgetIntegrationService {
  
  /**
   * Create budget records when a new department is created
   */
  async createBudgetForDepartment(department, createdBy) {
    try {
      logger.info(`Creating budget for new department: ${department.name}`, {
        departmentSettings: department.settings,
        createdBy: createdBy
      });
      
      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();
      
      // Create current month budget
      const currentBudget = new UniversityBudget({
        department: department.name,
        budgetPeriod: 'monthly',
        period: {
          start: new Date(currentYear, currentMonth, 1),
          end: new Date(currentYear, currentMonth + 1, 0),
          month: currentMonth + 1,
          year: currentYear
        },
        allocations: calculateAllocations(department.settings.defaultBudget),
        spent: {
          total: 0,
          premium: 0,
          costOptimized: 0
        },
        limits: {
          userCount: 0, // Will be updated by sync service
          requestsPerUser: department.settings.defaultDailyAPILimit,
          tokensPerUser: Math.min(TOKEN_LIMITS.MAX_TOKENS_PER_USER, Math.floor(department.settings.defaultMonthlyAPILimit * 1000 / 30)) // Rough daily token estimate, capped at 1M
        },
        alerts: {
          enabled: true,
          thresholds: {
            warning: 75,
            critical: 90,
            emergency: 95
          },
          recipients: []
        },
        status: 'active',
        createdBy: createdBy
      });
      
      await currentBudget.save();
      
      // Create next month budget (for seamless transition)
      const nextMonth = currentMonth + 1;
      const nextYear = nextMonth > 11 ? currentYear + 1 : currentYear;
      const adjustedMonth = nextMonth > 11 ? 0 : nextMonth;
      
      const nextBudget = new UniversityBudget({
        department: department.name,
        budgetPeriod: 'monthly',
        period: {
          start: new Date(nextYear, adjustedMonth, 1),
          end: new Date(nextYear, adjustedMonth + 1, 0),
          month: adjustedMonth + 1,
          year: nextYear
        },
        allocations: calculateAllocations(department.settings.defaultBudget),
        spent: { total: 0, premium: 0, costOptimized: 0 },
        limits: {
          userCount: 0,
          requestsPerUser: department.settings.defaultDailyAPILimit,
          tokensPerUser: Math.min(TOKEN_LIMITS.MAX_TOKENS_PER_USER, Math.floor(department.settings.defaultMonthlyAPILimit * 1000 / 30))
        },
        alerts: {
          enabled: true,
          thresholds: { warning: 75, critical: 90, emergency: 95 },
          recipients: []
        },
        status: 'active',
        createdBy: createdBy
      });
      
      await nextBudget.save();
      
      logger.info(`Created budgets for department ${department.name}: current month and next month`);
      return { currentBudget, nextBudget };
      
    } catch (error) {
      logger.error(`Failed to create budget for department ${department.name}:`, error);
      throw error;
    }
  }
  
  /**
   * Update budget settings when department settings change
   */
  async updateBudgetFromDepartment(department, updatedBy) {
    try {
      logger.info(`Updating budgets for department: ${department.name}`);
      
      // Get active budgets for this department
      const activeBudgets = await UniversityBudget.find({
        department: department.name,
        status: 'active'
      });
      
      const updates = {
        'limits.requestsPerUser': department.settings.defaultDailyAPILimit,
        'limits.tokensPerUser': Math.floor(department.settings.defaultMonthlyAPILimit * 1000 / 30),
        lastModifiedBy: updatedBy
      };
      
      // Update future budgets with new default allocation
      const futureDate = new Date();
      futureDate.setMonth(futureDate.getMonth() + 1);
      
      const futureBudgets = activeBudgets.filter(budget => 
        budget.period.start >= futureDate
      );
      
      for (const budget of futureBudgets) {
        budget.allocations.total = department.settings.defaultBudget;
        budget.allocations.premium = Math.floor(department.settings.defaultBudget * 0.3);
        budget.allocations.costOptimized = Math.floor(department.settings.defaultBudget * 0.7);
        budget.allocations.emergency = Math.floor(department.settings.defaultBudget * 0.1);
        budget.limits.requestsPerUser = department.settings.defaultDailyAPILimit;
        budget.limits.tokensPerUser = Math.floor(department.settings.defaultMonthlyAPILimit * 1000 / 30);
        budget.lastModifiedBy = updatedBy;
        
        await budget.save();
      }
      
      // Update current budgets with new limits only (preserve spending data)
      const currentBudgets = activeBudgets.filter(budget => 
        budget.period.start < futureDate && budget.period.end >= new Date()
      );
      
      for (const budget of currentBudgets) {
        budget.limits.requestsPerUser = department.settings.defaultDailyAPILimit;
        budget.limits.tokensPerUser = Math.floor(department.settings.defaultMonthlyAPILimit * 1000 / 30);
        budget.lastModifiedBy = updatedBy;
        
        await budget.save();
      }
      
      logger.info(`Updated ${activeBudgets.length} budgets for department ${department.name}`);
      return activeBudgets.length;
      
    } catch (error) {
      logger.error(`Failed to update budgets for department ${department.name}:`, error);
      throw error;
    }
  }
  
  /**
   * Handle department name changes by updating budget references
   */
  async handleDepartmentNameChange(oldName, newName, updatedBy) {
    try {
      logger.info(`Updating budget references from '${oldName}' to '${newName}'`);
      
      const result = await UniversityBudget.updateMany(
        { department: oldName },
        { 
          department: newName,
          lastModifiedBy: updatedBy
        }
      );
      
      logger.info(`Updated ${result.modifiedCount} budget records for department name change`);
      return result.modifiedCount;
      
    } catch (error) {
      logger.error(`Failed to update budget references for department name change:`, error);
      throw error;
    }
  }
  
  /**
   * Archive budgets when department is deleted or archived
   */
  async archiveBudgetsForDepartment(departmentName, archivedBy) {
    try {
      logger.info(`Archiving budgets for department: ${departmentName}`);
      
      const result = await UniversityBudget.updateMany(
        { 
          department: departmentName,
          status: { $in: ['active', 'frozen', 'exceeded'] }
        },
        { 
          status: 'archived',
          lastModifiedBy: archivedBy
        }
      );
      
      logger.info(`Archived ${result.modifiedCount} budget records for department ${departmentName}`);
      return result.modifiedCount;
      
    } catch (error) {
      logger.error(`Failed to archive budgets for department ${departmentName}:`, error);
      throw error;
    }
  }
  
  /**
   * Ensure budget data exists for existing departments (migration helper)
   */
  async ensureBudgetsExist() {
    try {
      logger.info('Checking that all departments have budget records...');
      
      const departments = await Department.find({ status: 'active' });
      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();
      
      let created = 0;
      let skipped = 0;
      
      for (const dept of departments) {
        // Check if current month budget exists
        const existingBudget = await UniversityBudget.findOne({
          department: dept.name,
          'period.year': currentYear,
          'period.month': currentMonth + 1,
          status: 'active'
        });
        
        if (!existingBudget) {
          await this.createBudgetForDepartment(dept, dept.createdBy);
          created++;
          logger.info(`Created missing budget for department: ${dept.name}`);
        } else {
          skipped++;
        }
      }
      
      logger.info(`Budget check complete: ${created} created, ${skipped} already existed`);
      return { created, skipped };
      
    } catch (error) {
      logger.error('Failed to ensure budgets exist:', error);
      throw error;
    }
  }
  
  /**
   * Get comprehensive budget summary by department
   */
  async getDepartmentBudgetSummary(departmentName, months = 3) {
    try {
      const endDate = new Date();
      const startDate = new Date();
      startDate.setMonth(startDate.getMonth() - months);
      
      const budgets = await UniversityBudget.find({
        department: departmentName,
        'period.start': { $gte: startDate },
        'period.end': { $lte: endDate }
      }).sort({ 'period.start': -1 });
      
      const summary = {
        department: departmentName,
        totalAllocated: budgets.reduce((sum, b) => sum + b.allocations.total, 0),
        totalSpent: budgets.reduce((sum, b) => sum + b.spent.total, 0),
        totalRemaining: budgets.reduce((sum, b) => sum + b.remaining.total, 0),
        monthlyBudgets: budgets.map(b => ({
          month: `${b.period.year}-${String(b.period.month).padStart(2, '0')}`,
          allocated: b.allocations.total,
          spent: b.spent.total,
          remaining: b.remaining.total,
          usagePercentage: Math.round((b.spent.total / b.allocations.total) * 100),
          status: b.status
        }))
      };
      
      return summary;
      
    } catch (error) {
      logger.error(`Failed to get budget summary for ${departmentName}:`, error);
      throw error;
    }
  }
}

// Export singleton instance
const departmentBudgetIntegration = new DepartmentBudgetIntegrationService();

module.exports = {
  DepartmentBudgetIntegrationService,
  departmentBudgetIntegration
};