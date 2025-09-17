const { UniversityBudget } = require('../models/university');
const { UniversityUsage } = require('../models/university');
const AuditService = require('./AuditService');
const { logger } = require('~/config');

/**
 * Enhanced Budget Management Service
 * Provides atomic budget operations, approval workflows, and real-time synchronization
 */
class BudgetManagementService {
  constructor() {
    this.pendingApprovals = new Map();
    this.budgetLocks = new Map();
  }

  /**
   * Create budget with atomic operations
   */
  async createBudget(budgetData, createdBy) {
    const session = await UniversityBudget.startSession();
    
    try {
      session.startTransaction();

      // Check for overlapping budgets
      const existingBudget = await UniversityBudget.findOne({
        department: budgetData.department,
        budgetPeriod: budgetData.budgetPeriod,
        'period.year': budgetData.period.year
      }).session(session);

      if (existingBudget) {
        throw new Error('Budget already exists for this department and period');
      }

      // Create budget
      const budget = new UniversityBudget({
        ...budgetData,
        createdBy,
        status: budgetData.requiresApproval ? 'pending_approval' : 'active',
        totalBudget: budgetData.totalBudget,
        remainingBudget: budgetData.totalBudget,
        totalSpent: 0,
        lastUpdated: new Date()
      });

      await budget.save({ session });

      // Log budget creation
      await AuditService.logAction({
        userId: createdBy,
        userEmail: createdBy.email,
        userRole: createdBy.role,
        action: 'BUDGET_CREATED',
        resourceType: 'BUDGET',
        resourceId: budget._id,
        description: `Created budget for ${budgetData.department}: $${budgetData.totalBudget}`,
        ipAddress: createdBy.ipAddress,
        result: 'SUCCESS',
        metadata: {
          department: budgetData.department,
          totalBudget: budgetData.totalBudget,
          period: budgetData.period,
          requiresApproval: budgetData.requiresApproval
        }
      });

      await session.commitTransaction();
      return budget;

    } catch (error) {
      await session.abortTransaction();
      logger.error('[BudgetService] Create budget error:', error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Update budget with atomic operations
   */
  async updateBudget(budgetId, updateData, updatedBy) {
    const session = await UniversityBudget.startSession();
    
    try {
      session.startTransaction();

      // Get current budget
      const budget = await UniversityBudget.findById(budgetId).session(session);
      if (!budget) {
        throw new Error('Budget not found');
      }

      // Check if budget is locked
      if (this.budgetLocks.has(budgetId)) {
        throw new Error('Budget is currently locked for processing');
      }

      // Calculate changes
      const changes = {};
      const oldValues = {};

      if (updateData.totalBudget !== undefined && updateData.totalBudget !== budget.totalBudget) {
        oldValues.totalBudget = budget.totalBudget;
        changes.totalBudget = updateData.totalBudget;
        changes.remainingBudget = updateData.totalBudget - budget.totalSpent;
      }

      if (updateData.status !== undefined && updateData.status !== budget.status) {
        oldValues.status = budget.status;
        changes.status = updateData.status;
      }

      // Update budget
      Object.assign(budget, updateData);
      budget.lastModifiedBy = updatedBy;
      budget.lastUpdated = new Date();

      await budget.save({ session });

      // Log budget update
      await AuditService.logAction({
        userId: updatedBy._id,
        userEmail: updatedBy.email,
        userRole: updatedBy.role,
        action: 'BUDGET_UPDATED',
        resourceType: 'BUDGET',
        resourceId: budget._id,
        description: `Updated budget for ${budget.department}`,
        ipAddress: updatedBy.ipAddress,
        result: 'SUCCESS',
        metadata: {
          oldValues,
          changes,
          updatedBy: updatedBy.email
        }
      });

      await session.commitTransaction();
      return budget;

    } catch (error) {
      await session.abortTransaction();
      logger.error('[BudgetService] Update budget error:', error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Record spending against budget with atomic operations
   */
  async recordSpending(department, amount, modelTier, metadata = {}) {
    const session = await UniversityBudget.startSession();
    
    try {
      session.startTransaction();

      // Get active budget for department
      const budget = await UniversityBudget.findOne({
        department,
        status: 'active',
        'period.start': { $lte: new Date() },
        'period.end': { $gte: new Date() }
      }).session(session);

      if (!budget) {
        throw new Error(`No active budget found for department: ${department}`);
      }

      // Check if budget has sufficient funds
      if (budget.remainingBudget < amount) {
        throw new Error(`Insufficient budget. Required: $${amount}, Available: $${budget.remainingBudget}`);
      }

      // Acquire budget lock
      const lockKey = `${department}:${budget._id}`;
      if (this.budgetLocks.has(lockKey)) {
        throw new Error('Budget is currently being updated');
      }

      this.budgetLocks.set(lockKey, Date.now());

      // Update budget
      budget.totalSpent += amount;
      budget.remainingBudget -= amount;
      budget.lastUpdated = new Date();

      // Update spending breakdown
      if (!budget.spendingBreakdown) {
        budget.spendingBreakdown = {};
      }

      if (!budget.spendingBreakdown[modelTier]) {
        budget.spendingBreakdown[modelTier] = 0;
      }
      budget.spendingBreakdown[modelTier] += amount;

      // Check budget thresholds
      const utilization = (budget.totalSpent / budget.totalBudget) * 100;
      if (utilization >= 100) {
        budget.status = 'exhausted';
      } else if (utilization >= 90) {
        budget.status = 'warning';
      }

      await budget.save({ session });

      // Create spending record
      const spendingRecord = {
        department,
        amount,
        modelTier,
        timestamp: new Date(),
        budgetId: budget._id,
        utilization: utilization,
        metadata
      };

      // Log spending
      await AuditService.logAction({
        userId: metadata.userId || 'system',
        userEmail: metadata.userEmail || 'system',
        userRole: metadata.userRole || 'system',
        action: 'BUDGET_SPENDING',
        resourceType: 'BUDGET',
        resourceId: budget._id,
        description: `Recorded spending of $${amount} for ${department}`,
        ipAddress: metadata.ipAddress,
        result: 'SUCCESS',
        severity: utilization >= 90 ? 'HIGH' : 'MEDIUM',
        metadata: {
          spendingRecord,
          remainingBudget: budget.remainingBudget,
          totalBudget: budget.totalBudget,
          utilization
        }
      });

      // Release budget lock
      this.budgetLocks.delete(lockKey);

      await session.commitTransaction();
      return { budget, spendingRecord };

    } catch (error) {
      await session.abortTransaction();
      
      // Release budget lock if error
      const lockKey = `${department}:${budgetId}`;
      this.budgetLocks.delete(lockKey);
      
      logger.error('[BudgetService] Record spending error:', error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Create budget approval request
   */
  async createApprovalRequest(budgetData, requestedBy) {
    const approvalId = `approval_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const approvalRequest = {
      id: approvalId,
      type: 'budget_creation',
      status: 'pending',
      requestedBy,
      requestedAt: new Date(),
      budgetData,
      approvers: this.getApproversForBudget(budgetData.totalBudget),
      currentApprover: 0,
      approvals: [],
      rejectionReason: null
    };

    this.pendingApprovals.set(approvalId, approvalRequest);

    // Log approval request
    await AuditService.logAction({
      userId: requestedBy._id,
      userEmail: requestedBy.email,
      userRole: requestedBy.role,
      action: 'BUDGET_APPROVAL_REQUESTED',
      resourceType: 'BUDGET',
      description: `Requested approval for budget: $${budgetData.totalBudget}`,
      ipAddress: requestedBy.ipAddress,
      result: 'PENDING',
      severity: 'MEDIUM',
      metadata: {
        approvalId,
        department: budgetData.department,
        totalBudget: budgetData.totalBudget,
        approvers: approvalRequest.approvers
      }
    });

    return approvalRequest;
  }

  /**
   * Process budget approval
   */
  async processApproval(approvalId, decision, approver, comments = '') {
    const approval = this.pendingApprovals.get(approvalId);
    if (!approval) {
      throw new Error('Approval request not found');
    }

    if (approval.status !== 'pending') {
      throw new Error('Approval request already processed');
    }

    const approverIndex = approval.approvers.findIndex(a => a.userId === approver._id);
    if (approverIndex === -1) {
      throw new Error('User is not an approver for this request');
    }

    if (approverIndex !== approval.currentApprover) {
      throw new Error('It is not your turn to approve this request');
    }

    // Record approval/rejection
    const approvalAction = {
      userId: approver._id,
      userEmail: approver.email,
      userRole: approver.role,
      decision,
      comments,
      timestamp: new Date()
    };

    approval.approvals.push(approvalAction);

    if (decision === 'reject') {
      approval.status = 'rejected';
      approval.rejectionReason = comments;
      
      // Log rejection
      await AuditService.logAction({
        userId: approver._id,
        userEmail: approver.email,
        userRole: approver.role,
        action: 'BUDGET_APPROVAL_REJECTED',
        resourceType: 'BUDGET',
        description: `Rejected budget approval for ${approval.budgetData.department}`,
        ipAddress: approver.ipAddress,
        result: 'REJECTED',
        severity: 'HIGH',
        metadata: {
          approvalId,
          rejectionReason: comments,
          requestedBy: approval.requestedBy.email
        }
      });

    } else if (approverIndex === approval.approvers.length - 1) {
      // Final approval
      approval.status = 'approved';
      
      // Create the budget
      await this.createBudget(approval.budgetData, approval.requestedBy);
      
      // Log final approval
      await AuditService.logAction({
        userId: approver._id,
        userEmail: approver.email,
        userRole: approver.role,
        action: 'BUDGET_APPROVAL_APPROVED',
        resourceType: 'BUDGET',
        description: `Approved budget for ${approval.budgetData.department}: $${approval.budgetData.totalBudget}`,
        ipAddress: approver.ipAddress,
        result: 'SUCCESS',
        severity: 'MEDIUM',
        metadata: {
          approvalId,
          totalBudget: approval.budgetData.totalBudget,
          approvers: approval.approvers.length
        }
      });

    } else {
      // Move to next approver
      approval.currentApprover++;
    }

    this.pendingApprovals.set(approvalId, approval);
    return approval;
  }

  /**
   * Get approvers based on budget amount
   */
  getApproversForBudget(amount) {
    if (amount > 100000) {
      return [
        { userId: 'dept_admin', role: 'DEPARTMENT_ADMIN' },
        { userId: 'university_admin', role: 'UNIVERSITY_ADMIN' }
      ];
    } else if (amount > 50000) {
      return [
        { userId: 'dept_admin', role: 'DEPARTMENT_ADMIN' }
      ];
    } else {
      return [
        { userId: 'dept_manager', role: 'DEPARTMENT_MANAGER' }
      ];
    }
  }

  /**
   * Get budget status and alerts
   */
  async getBudgetStatus(department) {
    const budget = await UniversityBudget.findOne({
      department,
      status: { $in: ['active', 'warning'] },
      'period.start': { $lte: new Date() },
      'period.end': { $gte: new Date() }
    });

    if (!budget) {
      return { status: 'no_budget' };
    }

    const utilization = (budget.totalSpent / budget.totalBudget) * 100;
    const dailyAverage = budget.totalSpent / this.getDaysInPeriod(budget.period);
    const projectedSpend = dailyAverage * this.getDaysInPeriod(budget.period);
    const daysRemaining = this.getDaysRemaining(budget.period);

    return {
      status: budget.status,
      utilization: Math.round(utilization),
      totalBudget: budget.totalBudget,
      totalSpent: budget.totalSpent,
      remainingBudget: budget.remainingBudget,
      dailyAverage: Math.round(dailyAverage * 100) / 100,
      projectedSpend: Math.round(projectedSpend * 100) / 100,
      daysRemaining,
      spendingBreakdown: budget.spendingBreakdown || {},
      alerts: this.generateBudgetAlerts(budget, utilization)
    };
  }

  /**
   * Generate budget alerts
   */
  generateBudgetAlerts(budget, utilization) {
    const alerts = [];

    if (utilization >= 100) {
      alerts.push({
        type: 'exhausted',
        severity: 'CRITICAL',
        message: 'Budget exhausted',
        action: 'immediate'
      });
    } else if (utilization >= 90) {
      alerts.push({
        type: 'warning',
        severity: 'HIGH',
        message: 'Budget at 90% utilization',
        action: 'review'
      });
    } else if (utilization >= 75) {
      alerts.push({
        type: 'caution',
        severity: 'MEDIUM',
        message: 'Budget at 75% utilization',
        action: 'monitor'
      });
    }

    // Check spending rate
    const daysInPeriod = this.getDaysInPeriod(budget.period);
    const daysPassed = this.getDaysPassed(budget.period);
    const expectedUtilization = (daysPassed / daysInPeriod) * 100;
    
    if (utilization > expectedUtilization * 1.5) {
      alerts.push({
        type: 'overspending',
        severity: 'HIGH',
        message: 'Spending rate higher than expected',
        action: 'review'
      });
    }

    return alerts;
  }

  /**
   * Get days in budget period
   */
  getDaysInPeriod(period) {
    const start = new Date(period.start);
    const end = new Date(period.end);
    return Math.ceil((end - start) / (1000 * 60 * 60 * 24));
  }

  /**
   * Get days passed in budget period
   */
  getDaysPassed(period) {
    const start = new Date(period.start);
    const now = new Date();
    return Math.ceil((now - start) / (1000 * 60 * 60 * 24));
  }

  /**
   * Get days remaining in budget period
   */
  getDaysRemaining(period) {
    const end = new Date(period.end);
    const now = new Date();
    return Math.ceil((end - now) / (1000 * 60 * 60 * 24));
  }

  /**
   * Clean up expired locks
   */
  cleanupExpiredLocks() {
    const now = Date.now();
    const expiredLocks = [];

    for (const [lockKey, timestamp] of this.budgetLocks.entries()) {
      if (now - timestamp > 30000) { // 30 seconds
        expiredLocks.push(lockKey);
      }
    }

    expiredLocks.forEach(lockKey => {
      this.budgetLocks.delete(lockKey);
    });

    if (expiredLocks.length > 0) {
      logger.info(`[BudgetService] Cleaned up ${expiredLocks.length} expired locks`);
    }
  }

  /**
   * Get pending approvals
   */
  getPendingApprovals() {
    return Array.from(this.pendingApprovals.values())
      .filter(approval => approval.status === 'pending');
  }

  /**
   * Get budget statistics
   */
  async getBudgetStatistics() {
    const [totalBudgets, activeBudgets, summary] = await Promise.all([
      UniversityBudget.countDocuments(),
      UniversityBudget.countDocuments({ status: 'active' }),
      UniversityBudget.aggregate([
        {
          $group: {
            _id: null,
            totalBudget: { $sum: '$totalBudget' },
            totalSpent: { $sum: '$totalSpent' },
            totalRemaining: { $sum: '$remainingBudget' },
            departmentCount: { $sum: 1 }
          }
        }
      ])
    ]);

    return {
      totalBudgets,
      activeBudgets,
      summary: summary[0] || {
        totalBudget: 0,
        totalSpent: 0,
        totalRemaining: 0,
        departmentCount: 0
      },
      pendingApprovals: this.getPendingApprovals().length,
      activeLocks: this.budgetLocks.size
    };
  }
}

// Create singleton instance
const budgetManagementService = new BudgetManagementService();

// Clean up expired locks every minute
setInterval(() => {
  budgetManagementService.cleanupExpiredLocks();
}, 60000);

module.exports = budgetManagementService;