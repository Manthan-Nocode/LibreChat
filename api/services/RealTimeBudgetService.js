const { logger } = require('@librechat/data-schemas');
const { UniversityBudget, UniversityUsage } = require('../models/university');
const { emitBudgetUpdate } = require('../server/websockets/budgetMonitor');

/**
 * Real-time budget synchronization service
 * Handles immediate budget updates when tokens are spent
 */
class RealTimeBudgetService {
  
  /**
   * Update budget spending in real-time when tokens are consumed
   */
  async updateBudgetSpending(userId, department, cost, modelTier, conversationId) {
    try {
      logger.debug('[RealTimeBudgetService] Starting budget update', {
        userId,
        department,
        cost: cost.total,
        modelTier
      });

      // Get current budget for department
      const budget = await UniversityBudget.getCurrentBudget(department);
      
      if (!budget) {
        logger.warn('[RealTimeBudgetService] No active budget found for department:', department);
        return null;
      }

      // Check if spending is allowed
      const canSpend = budget.canSpend(cost.total, modelTier);
      if (!canSpend.allowed) {
        logger.warn('[RealTimeBudgetService] Spending not allowed:', canSpend.reason);
        throw new Error(`Budget limit exceeded: ${canSpend.reason}`);
      }

      // Record the spending
      await budget.recordSpending(cost.total, modelTier);
      
      logger.info('[RealTimeBudgetService] Budget updated successfully', {
        department,
        spentAmount: cost.total,
        newTotal: budget.spent.total,
        remaining: budget.remaining.total
      });

      // Emit real-time update to connected clients
      await this.emitBudgetUpdate(department, budget);

      // Check for alert thresholds
      await this.checkAlertThresholds(budget);

      return budget;

    } catch (error) {
      logger.error('[RealTimeBudgetService] Failed to update budget spending:', error);
      throw error;
    }
  }

  /**
   * Emit real-time budget updates via websockets
   */
  async emitBudgetUpdate(department, budget) {
    try {
      const updateData = {
        department: budget.department,
        spent: budget.spent,
        remaining: budget.remaining,
        allocations: budget.allocations,
        status: budget.status,
        usagePercentage: (budget.spent.total / budget.allocations.total) * 100,
        timestamp: new Date().toISOString()
      };

      // Emit to department-specific room
      emitBudgetUpdate(`budget:${department}`, updateData);
      
      // Emit to global admin room
      emitBudgetUpdate('budget:global', updateData);

      logger.debug('[RealTimeBudgetService] Budget update emitted', {
        department,
        usagePercentage: updateData.usagePercentage
      });

    } catch (error) {
      logger.error('[RealTimeBudgetService] Failed to emit budget update:', error);
    }
  }

  /**
   * Check if budget alerts should be triggered
   */
  async checkAlertThresholds(budget) {
    try {
      const alerts = budget.checkAlertThresholds();
      
      if (alerts.length > 0) {
        logger.warn('[RealTimeBudgetService] Budget alerts triggered:', {
          department: budget.department,
          alerts: alerts.map(a => ({ type: a.type, percentage: a.percentage }))
        });

        // Update alert timestamps
        const now = new Date();
        alerts.forEach(alert => {
          budget.alerts.lastAlert[alert.type] = now;
        });
        
        await budget.save();

        // Emit alert notifications
        alerts.forEach(alert => {
          emitBudgetUpdate(`alert:${budget.department}`, {
            type: alert.type,
            department: budget.department,
            percentage: alert.percentage,
            threshold: alert.threshold,
            timestamp: now.toISOString()
          });
        });
      }

    } catch (error) {
      logger.error('[RealTimeBudgetService] Failed to check alert thresholds:', error);
    }
  }

  /**
   * Sync all budget spending from usage records (migration/repair function)
   */
  async syncAllBudgetSpending(startDate = null, endDate = null) {
    try {
      logger.info('[RealTimeBudgetService] Starting budget sync process');
      
      const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days ago
      const end = endDate || new Date();

      // Get all usage records in date range
      const usageRecords = await UniversityUsage.find({
        requestTime: { $gte: start, $lte: end },
        success: true
      }).lean();

      // Group by department and calculate totals
      const departmentTotals = {};
      
      usageRecords.forEach(record => {
        const dept = record.department || 'General';
        if (!departmentTotals[dept]) {
          departmentTotals[dept] = {
            total: 0,
            premium: 0,
            costOptimized: 0
          };
        }
        
        departmentTotals[dept].total += record.cost.total;
        if (record.modelTier === 'premium') {
          departmentTotals[dept].premium += record.cost.total;
        } else {
          departmentTotals[dept].costOptimized += record.cost.total;
        }
      });

      // Update budgets
      let updatedCount = 0;
      for (const [department, totals] of Object.entries(departmentTotals)) {
        const budget = await UniversityBudget.getCurrentBudget(department);
        
        if (budget) {
          // Reset spent amounts and recalculate
          budget.spent = totals;
          await budget.save();
          updatedCount++;
          
          logger.info(`[RealTimeBudgetService] Synced budget for ${department}:`, {
            totalSpent: totals.total,
            premiumSpent: totals.premium,
            costOptimizedSpent: totals.costOptimized
          });
        }
      }

      logger.info(`[RealTimeBudgetService] Budget sync completed. Updated ${updatedCount} budgets.`);
      return { updatedCount, departmentTotals };

    } catch (error) {
      logger.error('[RealTimeBudgetService] Budget sync failed:', error);
      throw error;
    }
  }

  /**
   * Get real-time budget status for department
   */
  async getBudgetStatus(department) {
    try {
      const budget = await UniversityBudget.getCurrentBudget(department);
      
      if (!budget) {
        return { found: false, message: 'No active budget found' };
      }

      const usagePercentage = (budget.spent.total / budget.allocations.total) * 100;
      
      return {
        found: true,
        department: budget.department,
        spent: budget.spent,
        remaining: budget.remaining,
        allocations: budget.allocations,
        usagePercentage,
        status: budget.status,
        canSpend: budget.canSpend(0.01, 'cost-optimized').allowed // Test with minimal amount
      };

    } catch (error) {
      logger.error('[RealTimeBudgetService] Failed to get budget status:', error);
      throw error;
    }
  }
}

// Export singleton instance
const realTimeBudgetService = new RealTimeBudgetService();

module.exports = {
  RealTimeBudgetService,
  realTimeBudgetService
};