const mongoose = require('mongoose');
const { validateDepartmentName, validateEmail, validateBudgetAmount, validateTokenCount } = require('../utils/validators');

const departmentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Department name is required'],
    trim: true,
    maxLength: [100, 'Department name cannot exceed 100 characters'],
    validate: {
      validator: validateDepartmentName,
      message: 'Invalid department name format'
    }
  },
  code: {
    type: String,
    required: [true, 'Department code is required'],
    uppercase: true,
    trim: true,
    maxLength: [10, 'Department code cannot exceed 10 characters'],
    validate: {
      validator: function(v) {
        return /^[A-Z0-9]+$/.test(v);
      },
      message: 'Department code can only contain uppercase letters and numbers'
    }
  },
  description: {
    type: String,
    maxLength: [500, 'Description cannot exceed 500 characters'],
    trim: true
  },
  head: {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      validate: {
        validator: async function(v) {
          if (!v) return true;
          const User = mongoose.model('User');
          const user = await User.findById(v);
          return user !== null;
        },
        message: 'Department head user not found'
      }
    },
    name: { 
      type: String,
      maxlength: [100, 'Head name cannot exceed 100 characters'],
      trim: true
    },
    email: { 
      type: String,
      validate: validateEmail,
      message: 'Please provide a valid email address for department head'
    }
  },
  settings: {
    defaultBudget: {
      type: Number,
      default: 1000,
      min: [0, 'Default budget cannot be negative'],
      max: [100000, 'Default budget cannot exceed $100,000'],
      validate: validateBudgetAmount
    },
    defaultDailyAPILimit: {
      type: Number,
      default: 100,
      min: [1, 'Daily API limit must be at least 1'],
      max: [10000, 'Daily API limit cannot exceed 10,000']
    },
    defaultMonthlyAPILimit: {
      type: Number,
      default: 3100, // Updated to be > 30x daily default (100*30=3000)
      min: [1, 'Monthly API limit must be at least 1'],
      max: [300000, 'Monthly API limit cannot exceed 300,000']
    },
    allowedModels: [{
      type: String,
      enum: {
        values: [
          'gpt-5', 'claude-sonnet-4', 'gemini-2.5-pro', 'claude-opus-4.1',
          'gpt-5-mini', 'gpt-4o-mini', 'claude-haiku', 'gemini-flash', 'gpt-5-nano'
        ],
        message: 'Invalid model specified'
      }
    }],
    autoEnrollment: {
      enabled: { type: Boolean, default: false },
      emailDomains: [{ 
        type: String,
        validate: {
          validator: function(domain) {
            if (!domain) return true;
            const domainRegex = /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
            return domainRegex.test(domain);
          },
          message: 'Invalid email domain format'
        }
      }],
      emailPatterns: [{ 
        type: String,
        validate: {
          validator: function(pattern) {
            if (!pattern) return true;
            // Basic pattern validation - should contain only letters, numbers, *, and -
            return /^[a-zA-Z0-9*-]+$/.test(pattern);
          },
          message: 'Email pattern can only contain letters, numbers, asterisks, and hyphens'
        }
      }]
    }
  },
  stats: {
    userCount: {
      type: Number,
      default: 0
    },
    activeUsers: {
      type: Number,
      default: 0
    },
    totalAPICallsThisMonth: {
      type: Number,
      default: 0
    },
    totalCostThisMonth: {
      type: Number,
      default: 0
    },
    lastActivityAt: Date
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'archived'],
    default: 'active'
  },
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

// Indexes for efficient queries
departmentSchema.index({ status: 1 });
departmentSchema.index({ 'settings.autoEnrollment.emailDomains': 1 });
departmentSchema.index({ name: 1 }, { unique: true });
departmentSchema.index({ code: 1 }, { unique: true });
departmentSchema.index({ 'head.userId': 1 });
departmentSchema.index({ createdBy: 1, createdAt: -1 });
departmentSchema.index({ lastModifiedBy: 1, updatedAt: -1 });
departmentSchema.index({ 'settings.defaultBudget': -1 });
departmentSchema.index({ 'settings.defaultDailyAPILimit': -1 });
departmentSchema.index({ 'settings.defaultMonthlyAPILimit': -1 });
departmentSchema.index({ 'stats.userCount': -1 });
departmentSchema.index({ 'stats.activeUsers': -1 });
departmentSchema.index({ 'stats.totalAPICallsThisMonth': -1 });
departmentSchema.index({ 'stats.totalCostThisMonth': -1 });
departmentSchema.index({ 'stats.lastActivityAt': -1 });

// Compound indexes for common queries
departmentSchema.index({ 
  status: 1, 
  'settings.autoEnrollment.enabled': 1 
});

departmentSchema.index({ 
  'stats.userCount': -1, 
  status: 1 
});

departmentSchema.index({ 
  'stats.totalCostThisMonth': -1, 
  status: 1 
});

departmentSchema.index({ 
  createdBy: 1, 
  status: 1, 
  createdAt: -1 
});

// Indexes for auto-enrollment
departmentSchema.index({ 
  'settings.autoEnrollment.enabled': 1, 
  status: 1 
});

departmentSchema.index({ 
  'settings.autoEnrollment.emailPatterns': 1, 
  'settings.autoEnrollment.enabled': 1 
});

// Indexes for model permissions
departmentSchema.index({ 
  'settings.allowedModels': 1, 
  status: 1 
});

// Indexes for head management
departmentSchema.index({ 
  'head.userId': 1, 
  status: 1 
});

departmentSchema.index({ 
  'head.email': 1, 
  status: 1 
});

// Text index for searching
departmentSchema.index({ 
  name: 'text', 
  code: 'text', 
  description: 'text',
  'head.name': 'text'
}, {
  weights: {
    name: 4,
    code: 3,
    description: 2,
    'head.name': 1
  },
  name: 'department_search_index'
});

// Partial index for active departments with auto-enrollment
departmentSchema.index({ 
  'settings.autoEnrollment.enabled': 1, 
  status: 1 
}, {
  partialFilterExpression: { 
    'settings.autoEnrollment.enabled': true,
    status: 'active'
  }
});

// Partial index for departments with heads
departmentSchema.index({ 
  'head.userId': 1, 
  status: 1 
}, {
  partialFilterExpression: { 
    'head.userId': { $exists: true },
    status: 'active'
  }
});

// Partial index for departments with high usage
departmentSchema.index({ 
  'stats.totalCostThisMonth': -1, 
  status: 1 
}, {
  partialFilterExpression: { 
    'stats.totalCostThisMonth': { $gt: 1000 },
    status: 'active'
  }
});

// Virtual for getting active user count
departmentSchema.virtual('activeUserCount').get(function() {
  return this.stats.activeUsers || 0;
});

// Static method to find department by email
departmentSchema.statics.findByEmail = async function(email) {
  const domain = email.split('@')[1];
  const localPart = email.split('@')[0].toLowerCase();
  
  // Try exact domain match first
  let department = await this.findOne({
    'settings.autoEnrollment.enabled': true,
    'settings.autoEnrollment.emailDomains': domain,
    status: 'active'
  });
  
  if (department) return department;
  
  // Try pattern matching
  const departments = await this.find({
    'settings.autoEnrollment.enabled': true,
    status: 'active'
  });
  
  for (const dept of departments) {
    for (const pattern of dept.settings.autoEnrollment.emailPatterns) {
      const regex = new RegExp(pattern.replace('*', '.*'), 'i');
      if (regex.test(localPart) || regex.test(email)) {
        return dept;
      }
    }
  }
  
  return null;
};

// Pre-save middleware to validate department data
departmentSchema.pre('validate', function(next) {
  // Validate that at least one model is allowed
  if (this.settings.allowedModels.length === 0) {
    this.invalidate('settings.allowedModels', 'At least one model must be allowed for the department');
  }
  
  // Validate that monthly limit is greater than or equal to daily limit
  if (this.settings.defaultMonthlyAPILimit < this.settings.defaultDailyAPILimit * 30) {
    this.invalidate('settings.defaultMonthlyAPILimit', 'Monthly API limit should be greater than or equal to daily limit × 30');
  }
  
  // Validate email domains if auto-enrollment is enabled
  if (this.settings.autoEnrollment.enabled && 
      this.settings.autoEnrollment.emailDomains.length === 0 && 
      this.settings.autoEnrollment.emailPatterns.length === 0) {
    this.invalidate('settings.autoEnrollment.emailDomains', 'At least one email domain or pattern must be specified when auto-enrollment is enabled');
  }
  
  // Validate that head email is provided if head name is provided
  if (this.head.name && !this.head.email) {
    this.invalidate('head.email', 'Head email is required when head name is provided');
  }
  
  // Validate that head name is provided if head email is provided
  if (this.head.email && !this.head.name) {
    this.invalidate('head.name', 'Head name is required when head email is provided');
  }
  
  next();
});

// Method to update stats
departmentSchema.methods.updateStats = async function() {
  const User = mongoose.model('User');
  const UniversityUsage = mongoose.model('UniversityUsage');
  
  const thisMonth = new Date();
  thisMonth.setDate(1);
  thisMonth.setHours(0, 0, 0, 0);
  
  // Count users in this department
  const userCount = await User.countDocuments({ department: this.name });
  const activeUsers = await User.countDocuments({ 
    department: this.name,
    lastLoginIP: { $exists: true }
  });
  
  // Get API usage stats for this month
  const usageStats = await UniversityUsage.aggregate([
    {
      $match: {
        department: this.name,
        requestTime: { $gte: thisMonth }
      }
    },
    {
      $group: {
        _id: null,
        totalCalls: { $sum: 1 },
        totalCost: { $sum: '$cost.total' },
        lastActivity: { $max: '$requestTime' }
      }
    }
  ]);
  
  const stats = usageStats[0] || { totalCalls: 0, totalCost: 0, lastActivity: null };
  
  this.stats = {
    userCount,
    activeUsers,
    totalAPICallsThisMonth: stats.totalCalls,
    totalCostThisMonth: stats.totalCost,
    lastActivityAt: stats.lastActivity
  };
  
  return this.save();
};

module.exports = mongoose.model('Department', departmentSchema);