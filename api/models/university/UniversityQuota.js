const mongoose = require('mongoose');

const universityQuotaSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
    index: true
  },
  businessUnit: {
    type: String,
    required: false
  },
  userRole: {
    type: String,
    enum: ['employee', 'manager', 'c_level', 'admin'],
    required: true
  },
  // Monthly quotas
  monthlyQuotas: {
    // Premium models quota (in USD)
    premium: {
      allocated: { type: Number, default: 50.00 }, // $50 for managers/c-level, $25 for employees
      used: { type: Number, default: 0 },
      remaining: { type: Number, default: 50.00 }
    },
    // Token quotas for cost-optimized models
    tokens: {
      allocated: { type: Number, default: 1000000 }, // 1M tokens
      used: { type: Number, default: 0 },
      remaining: { type: Number, default: 1000000 }
    }
  },
  // Daily limits for rate limiting
  dailyLimits: {
    requests: {
      allocated: { type: Number, default: 100 },
      used: { type: Number, default: 0 },
      remaining: { type: Number, default: 100 }
    },
    tokens: {
      allocated: { type: Number, default: 50000 }, // 50K tokens per day
      used: { type: Number, default: 0 },
      remaining: { type: Number, default: 50000 }
    }
  },
  // Quota period tracking
  currentPeriod: {
    month: { type: Number, required: true },
    year: { type: Number, required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true }
  },
  lastDailyReset: {
    type: Date,
    default: Date.now
  },
  // Alert settings
  alerts: {
    enabled: { type: Boolean, default: true },
    thresholds: {
      warning: { type: Number, default: 80 }, // Alert at 80% usage
      critical: { type: Number, default: 95 }  // Alert at 95% usage
    },
    lastWarningAlert: { type: Date },
    lastCriticalAlert: { type: Date }
  },
  // Override settings for special cases
  overrides: {
    unlimitedAccess: { type: Boolean, default: false },
    customPremiumQuota: { type: Number },
    customTokenQuota: { type: Number },
    notes: { type: String }
  },
  // Tracking
  isActive: {
    type: Boolean,
    default: true
  },
  lastUpdated: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes
universityQuotaSchema.index({ 'currentPeriod.month': 1, 'currentPeriod.year': 1 });
universityQuotaSchema.index({ businessUnit: 1 });
universityQuotaSchema.index({ userRole: 1 });
universityQuotaSchema.index({ lastDailyReset: 1 });

// Pre-save middleware to calculate remaining quotas
universityQuotaSchema.pre('save', function(next) {
  // Calculate remaining quotas
  this.monthlyQuotas.premium.remaining = 
    this.monthlyQuotas.premium.allocated - this.monthlyQuotas.premium.used;
  
  this.monthlyQuotas.tokens.remaining = 
    this.monthlyQuotas.tokens.allocated - this.monthlyQuotas.tokens.used;
  
  this.dailyLimits.requests.remaining = 
    this.dailyLimits.requests.allocated - this.dailyLimits.requests.used;
  
  this.dailyLimits.tokens.remaining = 
    this.dailyLimits.tokens.allocated - this.dailyLimits.tokens.used;
  
  this.lastUpdated = new Date();
  next();
});

// Static method to get default quotas by role
universityQuotaSchema.statics.getDefaultQuotasByRole = function(userRole) {
  const quotaTemplates = {
    student: {
      monthlyQuotas: {
        premium: { allocated: 25.00, used: 0, remaining: 25.00 },
        tokens: { allocated: 500000, used: 0, remaining: 500000 }
      },
      dailyLimits: {
        requests: { allocated: 50, used: 0, remaining: 50 },
        tokens: { allocated: 25000, used: 0, remaining: 25000 }
      }
    },
    faculty: {
      monthlyQuotas: {
        premium: { allocated: 100.00, used: 0, remaining: 100.00 },
        tokens: { allocated: 2000000, used: 0, remaining: 2000000 }
      },
      dailyLimits: {
        requests: { allocated: 200, used: 0, remaining: 200 },
        tokens: { allocated: 100000, used: 0, remaining: 100000 }
      }
    },
    admin: {
      monthlyQuotas: {
        premium: { allocated: 500.00, used: 0, remaining: 500.00 },
        tokens: { allocated: 10000000, used: 0, remaining: 10000000 }
      },
      dailyLimits: {
        requests: { allocated: 1000, used: 0, remaining: 1000 },
        tokens: { allocated: 500000, used: 0, remaining: 500000 }
      }
    }
  };
  
  return quotaTemplates[userRole] || quotaTemplates.student;
};

// Instance method to check if user can make request
universityQuotaSchema.methods.canMakeRequest = function(tokensNeeded = 0, cost = 0, modelTier = 'cost-optimized') {
  const now = new Date();
  
  // Check if daily reset is needed
  const lastReset = new Date(this.lastDailyReset);
  if (now.getDate() !== lastReset.getDate() || 
      now.getMonth() !== lastReset.getMonth() || 
      now.getFullYear() !== lastReset.getFullYear()) {
    this.resetDailyLimits();
  }
  
  // Check overrides
  if (this.overrides.unlimitedAccess) {
    return { allowed: true, reason: 'unlimited_access' };
  }
  
  // Check daily request limit
  if (this.dailyLimits.requests.remaining <= 0) {
    return { allowed: false, reason: 'daily_requests_exceeded' };
  }
  
  // Check daily token limit
  if (this.dailyLimits.tokens.remaining < tokensNeeded) {
    return { allowed: false, reason: 'daily_tokens_exceeded' };
  }
  
  // Check monthly quotas based on model tier
  if (modelTier === 'premium') {
    if (this.monthlyQuotas.premium.remaining < cost) {
      return { allowed: false, reason: 'monthly_premium_quota_exceeded' };
    }
  } else {
    if (this.monthlyQuotas.tokens.remaining < tokensNeeded) {
      return { allowed: false, reason: 'monthly_token_quota_exceeded' };
    }
  }
  
  return { allowed: true, reason: 'within_limits' };
};

// Instance method to consume quota
universityQuotaSchema.methods.consumeQuota = function(tokensUsed, cost, modelTier) {
  this.dailyLimits.requests.used += 1;
  this.dailyLimits.requests.remaining -= 1;
  
  this.dailyLimits.tokens.used += tokensUsed;
  this.dailyLimits.tokens.remaining -= tokensUsed;
  
  if (modelTier === 'premium') {
    this.monthlyQuotas.premium.used += cost;
    this.monthlyQuotas.premium.remaining -= cost;
  } else {
    this.monthlyQuotas.tokens.used += tokensUsed;
    this.monthlyQuotas.tokens.remaining -= tokensUsed;
  }
  
  return this.save();
};

// Instance method to reset daily limits
universityQuotaSchema.methods.resetDailyLimits = function() {
  this.dailyLimits.requests.used = 0;
  this.dailyLimits.requests.remaining = this.dailyLimits.requests.allocated;
  
  this.dailyLimits.tokens.used = 0;
  this.dailyLimits.tokens.remaining = this.dailyLimits.tokens.allocated;
  
  this.lastDailyReset = new Date();
};

// Static method to reset monthly quotas for all users
universityQuotaSchema.statics.resetMonthlyQuotas = function() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  
  return this.updateMany(
    {
      $or: [
        { 'currentPeriod.month': { $ne: month } },
        { 'currentPeriod.year': { $ne: year } }
      ]
    },
    {
      $set: {
        'monthlyQuotas.premium.used': 0,
        'monthlyQuotas.tokens.used': 0,
        'currentPeriod.month': month,
        'currentPeriod.year': year,
        'currentPeriod.startDate': new Date(year, month - 1, 1),
        'currentPeriod.endDate': new Date(year, month, 0),
        lastUpdated: now
      }
    }
  );
};

module.exports = mongoose.model('UniversityQuota', universityQuotaSchema);