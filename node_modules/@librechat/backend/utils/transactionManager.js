const mongoose = require('mongoose');
const { logger } = require('@librechat/data-schemas');

class TransactionManager {
  static async withTransaction(operation, res, options = {}) {
    const session = await mongoose.startSession();
    const startTime = Date.now();
    const transactionId = new mongoose.Types.ObjectId().toString();

    try {
      session.startTransaction({
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority', j: true },
        maxTimeMS: 30000,
        ...options
      });

      logger.info(`Transaction started: ${transactionId}`);

      const timeoutId = setTimeout(() => {
        throw new Error(`Transaction timeout after 30 seconds: ${transactionId}`);
      }, 30000);

      const result = await operation(session);
      clearTimeout(timeoutId);

      await session.commitTransaction();

      const duration = Date.now() - startTime;
      logger.info(`Transaction completed: ${transactionId} (${duration}ms)`);

      return res.json({
        success: true,
        data: result,
        transactionId,
        duration,
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      await session.abortTransaction();

      const duration = Date.now() - startTime;
      logger.error('Transaction failed:', {
        error: error.message,
        stack: error.stack,
        transactionId,
        duration,
        userId: res.req?.user?.id,
        path: res.req?.path
      });

      const statusCode = error.status || 500;
      const errorType = error.code || 'TRANSACTION_FAILED';

      return res.status(statusCode).json({
        success: false,
        error: {
          type: errorType,
          message: process.env.NODE_ENV === 'development' ? error.message : 'Transaction failed',
          transactionId,
          duration,
          timestamp: new Date().toISOString()
        }
      });
    } finally {
      await session.endSession();
    }
  }

  static async validateIntegrity(models, session) {
    const validationErrors = [];

    for (const model of models) {
      if (model.validateSync) {
        const validationError = model.validateSync();
        if (validationError) {
          validationErrors.push({
            model: model.constructor.modelName,
            error: validationError.message
          });
        }
      }
    }

    if (validationErrors.length > 0) {
      throw new Error(`Integrity validation failed: ${JSON.stringify(validationErrors)}`);
    }

    return true;
  }

  static async executeWithRetry(operation, maxRetries = 3, delay = 1000) {
    let lastError;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error;

        if (attempt === maxRetries) {
          throw error;
        }

        if (error.name === 'MongoNetworkError' ||
            error.name === 'MongoTimeoutError' ||
            error.message.includes('ECONNRESET') ||
            error.message.includes('ETIMEDOUT')) {

          const waitTime = delay * Math.pow(2, attempt - 1);
          logger.warn(`Retry attempt ${attempt}/${maxRetries} after ${waitTime}ms for error: ${error.message}`);

          await new Promise(resolve => setTimeout(resolve, waitTime));
        } else {
          throw error;
        }
      }
    }

    throw lastError;
  }

  static createBudgetUpdateOperation(userId, budgetAllocation, adminUser) {
    return async (session) => {
      const { User } = require('~/models');
      const { CompanyQuota, CompanyBudget, CompanyUsage } = require('~/models/company');

      if (!mongoose.Types.ObjectId.isValid(userId)) {
        throw new Error('Invalid user ID format');
      }

      if (typeof budgetAllocation !== 'number' || budgetAllocation < 0 || budgetAllocation > 100000) {
        throw new Error('Invalid budget allocation amount');
      }

      const user = await User.findById(userId).session(session);
      if (!user) {
        throw new Error('User not found');
      }

      let quota = await CompanyQuota.findOne({ userId }).session(session);
      let budget = await CompanyBudget.getCurrentBudget(user.department || 'General').session(session);

      if (!quota) {
        quota = new CompanyQuota({
          userId,
          department: user.department || 'General',
          userRole: user.role,
          currentPeriod: {
            month: new Date().getMonth() + 1,
            year: new Date().getFullYear(),
            startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
            endDate: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0)
          }
        });
      }

      const currentAllocated = quota.monthlyQuotas.premium.allocated;
      const difference = budgetAllocation - currentAllocated;

      if (budget && budget.allocations.total < (budget.spent.total + difference)) {
        throw new Error(`Insufficient department budget. Required: $${difference}, Available: $${budget.allocations.total - budget.spent.total}`);
      }

      quota.monthlyQuotas.premium.allocated = budgetAllocation;
      quota.monthlyQuotas.premium.remaining = budgetAllocation - quota.monthlyQuotas.premium.used;
      quota.lastUpdated = new Date();

      if (budget) {
        budget.allocations.premium = budgetAllocation;
        budget.remaining.total = budget.allocations.total - budget.spent.total;
        budget.remaining.premium = budget.allocations.premium - budget.spent.premium;
        budget.lastModifiedBy = adminUser.id;
      }

      const auditLog = {
        userId: adminUser.id,
        action: 'BUDGET_UPDATE',
        targetUserId: userId,
        details: {
          previousAllocation: currentAllocated,
          newAllocation: budgetAllocation,
          difference,
          department: user.department || 'General'
        },
        transactionId: session.id,
        timestamp: new Date()
      };

      await quota.save({ session });
      if (budget) await budget.save({ session });

      const UniversityAuditLog = mongoose.models.UniversityAuditLog ||
        mongoose.model('UniversityAuditLog', new mongoose.Schema({
          userId: mongoose.Schema.Types.ObjectId,
          action: String,
          targetUserId: mongoose.Schema.Types.ObjectId,
          details: mongoose.Schema.Types.Mixed,
          transactionId: String,
          timestamp: { type: Date, default: Date.now }
        }));

      await UniversityAuditLog.create([auditLog], { session });

      return {
        user,
        quota,
        budget,
        auditLog
      };
    };
  }
}

module.exports = { TransactionManager };