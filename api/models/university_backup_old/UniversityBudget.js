const mongoose = require('mongoose');

const universityBudgetSchema = new mongoose.Schema({
  department: {
    type: String,
    required: true,
    index: true
  },
  budgetPeriod: {
    type: String,
    enum: ['monthly', 'semester', 'yearly'],
    default: 'monthly'
  },
  period: {
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    month: { type: Number }, // 1-12
    year: { type: Number, required: true },
    semester: { type: String, enum: ['fall', 'spring', 'summer'] }
  },
  // Budget allocations in USD
  allocations: {
    total: { type: Number, required: true, default: 0 },
    premium: { type: Number, required: true, default: 0 },
    costOptimized: { type: Number, required: true, default: 0 },
    emergency: { type: Number, default: 0 } // Emergency fund
  },
  // Current spending
  spent: {
    total: { type: Number, default: 0 },
    premium: { type: Number, default: 0 },
    costOptimized: { type: Number, default: 0 }
  },
  // Remaining budget
  remaining: {
    total: { type: Number, default: 0 },
    premium: { type: Number, default: 0 },
    costOptimized: { type: Number, default: 0 }
  },
  // Usage limits
  limits: {
    userCount: { type: Number, default: 0 }, // Max users in department
    requestsPerUser: { type: Number, default: 100 }, // Daily requests per user
    tokensPerUser: { type: Number, default: 50000 } // Daily tokens per user
  },
  // Alert settings
  alerts: {
    enabled: { type: Boolean, default: true },
    thresholds: {
      warning: { type: Number, default: 75 }, // Alert at 75% budget used
      critical: { type: Number, default: 90 }, // Alert at 90% budget used
      emergency: { type: Number, default: 95 } // Emergency alert at 95%
    },
    recipients: [{ 
      email: String,
      role: { type: String, enum: ['admin', 'department_head', 'finance'] }
    }],
    lastAlert: {
      warning: { type: Date },
      critical: { type: Date },
      emergency: { type: Date }
    }
  },
  // Status and controls
  status: {
    type: String,
    enum: ['active', 'frozen', 'exceeded', 'suspended'],
    default: 'active'
  },
  autoRenew: {
    type: Boolean,
    default: true
  },
  // Approval workflow
  approval: {
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    notes: { type: String }
  },
  // Tracking
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  lastModifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Compound indexes
universityBudgetSchema.index({ department: 1, 'period.year': 1, 'period.month': 1 }, { unique: true });
universityBudgetSchema.index({ budgetPeriod: 1, status: 1 });
universityBudgetSchema.index({ 'period.start': 1, 'period.end': 1 });

// Pre-save middleware to calculate remaining budget
universityBudgetSchema.pre('save', function(next) {
  this.remaining.total = this.allocations.total - this.spent.total;
  this.remaining.premium = this.allocations.premium - this.spent.premium;
  this.remaining.costOptimized = this.allocations.costOptimized - this.spent.costOptimized;
  
  // Update status based on spending
  const usagePercentage = (this.spent.total / this.allocations.total) * 100;
  
  if (usagePercentage >= 95 && this.status !== 'suspended') {
    this.status = 'exceeded';
  } else if (usagePercentage >= 90 && this.status !== 'exceeded') {
    this.status = 'frozen';
  } else if (this.status === 'frozen' && usagePercentage < 90) {
    this.status = 'active';
  }
  
  next();
});

// Static method to get current budget for department
universityBudgetSchema.statics.getCurrentBudget = function(department) {
  const now = new Date();
  return this.findOne({
    department: department,
    'period.start': { $lte: now },
    'period.end': { $gte: now },
    status: { $in: ['active', 'frozen', 'exceeded'] }
  });
};

// Static method to get budget summary for all departments
universityBudgetSchema.statics.getBudgetSummary = function(startDate, endDate) {
  return this.aggregate([
    {
      $match: {
        'period.start': { $lte: endDate },
        'period.end': { $gte: startDate }
      }
    },
    {
      $group: {
        _id: '$department',
        totalAllocated: { $sum: '$allocations.total' },
        totalSpent: { $sum: '$spent.total' },
        totalRemaining: { $sum: '$remaining.total' },
        budgetCount: { $sum: 1 },
        avgUsagePercent: {
          $avg: {
            $multiply: [
              { $divide: ['$spent.total', '$allocations.total'] },
              100
            ]
          }
        }
      }
    },
    {
      $sort: { totalSpent: -1 }
    }
  ]);
};

// Static method to create monthly budgets for all departments
universityBudgetSchema.statics.createMonthlyBudgets = function(departments, year, month, defaultBudgets, createdBy) {
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0);
  
  const budgets = departments.map(dept => ({
    department: dept.name,
    budgetPeriod: 'monthly',
    period: {
      start: startDate,
      end: endDate,
      month: month,
      year: year
    },
    allocations: defaultBudgets[dept.name] || {
      total: 1000,
      premium: 300,
      costOptimized: 700
    },
    createdBy: createdBy
  }));
  
  return this.insertMany(budgets);
};

// Instance method to check if spending is allowed
universityBudgetSchema.methods.canSpend = function(amount, modelTier = 'costOptimized') {
  if (this.status === 'suspended') {
    return { allowed: false, reason: 'budget_suspended' };
  }
  
  if (this.status === 'exceeded') {
    return { allowed: false, reason: 'budget_exceeded' };
  }
  
  // Check specific model tier budget
  const tierBudget = modelTier === 'premium' ? 'premium' : 'costOptimized';
  
  if (this.remaining[tierBudget] < amount) {
    return { 
      allowed: false, 
      reason: `${tierBudget}_budget_insufficient`,
      remaining: this.remaining[tierBudget]
    };
  }
  
  return { allowed: true, remaining: this.remaining[tierBudget] };
};

// Instance method to record spending
universityBudgetSchema.methods.recordSpending = function(amount, modelTier = 'costOptimized') {
  const tierBudget = modelTier === 'premium' ? 'premium' : 'costOptimized';
  
  this.spent.total += amount;
  this.spent[tierBudget] += amount;
  
  return this.save();
};

// Instance method to check if alerts should be sent
universityBudgetSchema.methods.checkAlertThresholds = function() {
  const usagePercentage = (this.spent.total / this.allocations.total) * 100;
  const alerts = [];
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  
  // Check warning threshold
  if (usagePercentage >= this.alerts.thresholds.warning && 
      (!this.alerts.lastAlert.warning || this.alerts.lastAlert.warning < oneHourAgo)) {
    alerts.push({
      type: 'warning',
      percentage: usagePercentage,
      threshold: this.alerts.thresholds.warning
    });
  }
  
  // Check critical threshold
  if (usagePercentage >= this.alerts.thresholds.critical &&
      (!this.alerts.lastAlert.critical || this.alerts.lastAlert.critical < oneHourAgo)) {
    alerts.push({
      type: 'critical',
      percentage: usagePercentage,
      threshold: this.alerts.thresholds.critical
    });
  }
  
  // Check emergency threshold
  if (usagePercentage >= this.alerts.thresholds.emergency &&
      (!this.alerts.lastAlert.emergency || this.alerts.lastAlert.emergency < oneHourAgo)) {
    alerts.push({
      type: 'emergency',
      percentage: usagePercentage,
      threshold: this.alerts.thresholds.emergency
    });
  }
  
  return alerts;
};

module.exports = mongoose.model('UniversityBudget', universityBudgetSchema);