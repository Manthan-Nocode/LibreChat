const mongoose = require('mongoose');

// University System Settings Schema
const universitySettingsSchema = new mongoose.Schema({
  // Singleton pattern - only one settings document
  _id: {
    type: mongoose.Schema.Types.ObjectId,
    default: () => new mongoose.Types.ObjectId('000000000000000000000001')
  },
  
  // General system settings
  general: {
    organizationName: {
      type: String,
      default: 'Extension Labs University',
      maxlength: 200
    },
    domain: {
      type: String,
      default: 'extensionlabs.edu',
      maxlength: 100
    },
    timezone: {
      type: String,
      default: 'UTC',
      enum: [
        'UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 
        'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Asia/Tokyo'
      ]
    },
    language: {
      type: String,
      default: 'en',
      enum: ['en', 'es', 'fr', 'de', 'ja', 'zh']
    },
    sessionTimeout: {
      type: Number,
      default: 24, // hours
      min: 1,
      max: 168 // 1 week
    }
  },
  
  // Budget management settings
  budget: {
    defaultMonthlyLimit: {
      type: Number,
      default: 100.00, // USD
      min: 0
    },
    defaultDailyLimit: {
      type: Number,
      default: 10.00, // USD
      min: 0
    },
    alertThreshold: {
      type: Number,
      default: 80, // percentage
      min: 10,
      max: 95
    },
    autoRenewal: {
      type: Boolean,
      default: true
    },
    costPerToken: {
      type: Number,
      default: 0.001, // USD per token
      min: 0
    },
    emergencyFundPercentage: {
      type: Number,
      default: 10, // percentage of total budget
      min: 0,
      max: 50
    }
  },
  
  // Subscription and billing settings
  subscription: {
    currentPlan: {
      type: String,
      enum: ['basic', 'pro', 'enterprise'],
      default: 'pro'
    },
    billingPeriod: {
      type: String,
      enum: ['monthly', 'annual'],
      default: 'monthly'
    },
    planChangedAt: {
      type: Date,
      default: Date.now
    },
    autoRenewal: {
      type: Boolean,
      default: true
    },
    paymentMethod: {
      type: String,
      default: 'invoice',
      enum: ['invoice', 'card', 'bank_transfer']
    }
  },
  
  // Access control settings
  access: {
    allowRegistration: {
      type: Boolean,
      default: true
    },
    requireApproval: {
      type: Boolean,
      default: false
    },
    defaultRole: {
      type: String,
      default: 'student',
      enum: ['student', 'faculty', 'admin']
    },
    maxUsersPerDepartment: {
      type: Number,
      default: 1000,
      min: 1
    },
    passwordPolicy: {
      minLength: {
        type: Number,
        default: 8,
        min: 6,
        max: 32
      },
      requireSpecialChar: {
        type: Boolean,
        default: true
      },
      requireNumbers: {
        type: Boolean,
        default: true
      },
      expiryDays: {
        type: Number,
        default: 90,
        min: 30,
        max: 365
      }
    }
  },
  
  // Notification settings
  notifications: {
    emailAlerts: {
      type: Boolean,
      default: true
    },
    budgetAlerts: {
      type: Boolean,
      default: true
    },
    securityAlerts: {
      type: Boolean,
      default: true
    },
    usageReports: {
      type: Boolean,
      default: true
    },
    reportFrequency: {
      type: String,
      default: 'weekly',
      enum: ['daily', 'weekly', 'monthly']
    },
    adminEmails: [{
      type: String,
      validate: {
        validator: function(email) {
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
        },
        message: 'Invalid email format'
      }
    }]
  },
  
  // API and system settings
  api: {
    rateLimit: {
      type: Number,
      default: 100, // requests per minute
      min: 10,
      max: 1000
    },
    maxTokensPerRequest: {
      type: Number,
      default: 4000,
      min: 100,
      max: 32000
    },
    enableAPIKeys: {
      type: Boolean,
      default: true
    },
    logRetentionDays: {
      type: Number,
      default: 30,
      min: 7,
      max: 365
    },
    requestTimeout: {
      type: Number,
      default: 30, // seconds
      min: 5,
      max: 120
    }
  },
  
  // Security settings
  security: {
    enableTwoFactor: {
      type: Boolean,
      default: false
    },
    sessionExpiry: {
      type: Number,
      default: 24, // hours
      min: 1,
      max: 168
    },
    maxLoginAttempts: {
      type: Number,
      default: 5,
      min: 3,
      max: 10
    },
    ipWhitelist: [String],
    auditLogLevel: {
      type: String,
      default: 'standard',
      enum: ['minimal', 'standard', 'detailed', 'verbose']
    },
    encryptionKey: {
      type: String,
      select: false // Never return in queries for security
    }
  },
  
  // Feature flags and experimental settings
  features: {
    advancedAnalytics: {
      type: Boolean,
      default: true
    },
    realTimeMonitoring: {
      type: Boolean,
      default: true
    },
    automatedReports: {
      type: Boolean,
      default: true
    },
    complianceTracking: {
      type: Boolean,
      default: true
    },
    experimentalModels: {
      type: Boolean,
      default: false
    }
  },
  
  // System maintenance settings
  maintenance: {
    scheduledDowntime: {
      enabled: { type: Boolean, default: false },
      startTime: Date,
      endTime: Date,
      message: String
    },
    backupFrequency: {
      type: String,
      default: 'daily',
      enum: ['hourly', 'daily', 'weekly']
    },
    autoUpdates: {
      type: Boolean,
      default: false
    }
  },
  
  // Tracking
  lastModifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  version: {
    type: Number,
    default: 1
  }
}, {
  timestamps: true,
  collection: 'university_settings' // Ensure consistent collection name
});

// Index for efficient queries
universitySettingsSchema.index({ updatedAt: -1 });

// Pre-save middleware to increment version
universitySettingsSchema.pre('save', function(next) {
  if (this.isModified() && !this.isNew) {
    this.version += 1;
  }
  next();
});

// Static method to get settings (singleton pattern)
universitySettingsSchema.statics.getSettings = async function() {
  let settings = await this.findById('000000000000000000000001');
  
  if (!settings) {
    // Create default settings if none exist
    settings = new this({
      _id: new mongoose.Types.ObjectId('000000000000000000000001')
    });
    await settings.save();
  }
  
  return settings;
};

// Static method to update settings
universitySettingsSchema.statics.updateSettings = async function(newSettings, userId = null) {
  const settings = await this.getSettings();
  
  // Deep merge new settings with existing ones
  Object.keys(newSettings).forEach(category => {
    if (typeof newSettings[category] === 'object' && !Array.isArray(newSettings[category])) {
      settings[category] = { ...settings[category], ...newSettings[category] };
    } else {
      settings[category] = newSettings[category];
    }
  });
  
  if (userId) {
    settings.lastModifiedBy = userId;
  }
  
  await settings.save();
  return settings;
};

// Instance method to validate settings
universitySettingsSchema.methods.validateSettings = function() {
  const errors = [];
  
  // Validate budget thresholds
  if (this.budget.alertThreshold >= 95) {
    errors.push('Alert threshold must be less than 95%');
  }
  
  // Validate daily vs monthly limits
  if (this.budget.defaultDailyLimit * 31 > this.budget.defaultMonthlyLimit) {
    errors.push('Daily limit exceeds monthly limit when calculated over 31 days');
  }
  
  // Validate admin emails
  if (this.notifications.adminEmails.length === 0) {
    errors.push('At least one admin email is required');
  }
  
  return errors;
};

// Instance method to export settings for backup
universitySettingsSchema.methods.exportSettings = function() {
  return {
    general: this.general,
    budget: this.budget,
    access: this.access,
    notifications: this.notifications,
    api: this.api,
    security: {
      ...this.security.toObject(),
      encryptionKey: undefined // Never export encryption key
    },
    features: this.features,
    maintenance: this.maintenance,
    exportedAt: new Date().toISOString(),
    version: this.version
  };
};

module.exports = mongoose.model('UniversitySettings', universitySettingsSchema);