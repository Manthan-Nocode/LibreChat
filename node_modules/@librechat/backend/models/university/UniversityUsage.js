const mongoose = require('mongoose');

const universityUsageSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  sessionId: {
    type: String,
    required: true
  },
  conversationId: {
    type: String, // Changed to String to handle UUIDs from LibreChat
    required: false
  },
  messageId: {
    type: String, // Changed to String to handle UUIDs from LibreChat
    required: false
  },
  model: {
    type: String,
    required: true
    // Removed enum restriction to support dynamic model names from OpenRouter, Groq, etc.
  },
  tokensUsed: {
    input: { type: Number, required: true, default: 0 },
    output: { type: Number, required: true, default: 0 },
    total: { type: Number, required: true, default: 0 }
  },
  cost: {
    input: { type: Number, required: true, default: 0 },
    output: { type: Number, required: true, default: 0 },
    total: { type: Number, required: true, default: 0 }
  },
  modelTier: {
    type: String,
    enum: ['premium', 'cost-optimized', 'openrouter', 'groq', 'tavily', 'tool', 'standard'],
    required: true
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
  requestTime: {
    type: Date,
    default: Date.now
  },
  responseTime: {
    type: Date,
    required: false
  },
  latency: {
    type: Number, // milliseconds
    required: false
  },
  success: {
    type: Boolean,
    default: true
  },
  errorCode: {
    type: String,
    required: false
  },
  quotaExceeded: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  // Automatic expiration after 30 days for GDPR compliance
  expires: 30 * 24 * 60 * 60 // 30 days in seconds
});

// Indexes for efficient querying
universityUsageSchema.index({ userId: 1, requestTime: -1 });
universityUsageSchema.index({ model: 1, requestTime: -1 });
universityUsageSchema.index({ businessUnit: 1, requestTime: -1 });
universityUsageSchema.index({ userRole: 1, requestTime: -1 });
universityUsageSchema.index({ requestTime: 1 }); // For time-based queries
universityUsageSchema.index({ 'cost.total': 1, requestTime: -1 }); // For cost analysis

// Virtual for calculating session duration
universityUsageSchema.virtual('duration').get(function() {
  if (this.responseTime && this.requestTime) {
    return this.responseTime - this.requestTime;
  }
  return null;
});

// Static methods for analytics
universityUsageSchema.statics.getCostByUser = function(userId, startDate, endDate) {
  return this.aggregate([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        requestTime: { $gte: startDate, $lte: endDate }
      }
    },
    {
      $group: {
        _id: '$model',
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        requestCount: { $sum: 1 }
      }
    },
    {
      $sort: { totalCost: -1 }
    }
  ]);
};

universityUsageSchema.statics.getBusinessUnitUsage = function(businessUnit, startDate, endDate) {
  return this.aggregate([
    {
      $match: {
        businessUnit: businessUnit,
        requestTime: { $gte: startDate, $lte: endDate }
      }
    },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: '%Y-%m-%d', date: '$requestTime' } },
          model: '$model'
        },
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        requestCount: { $sum: 1 }
      }
    },
    {
      $sort: { '_id.date': 1, totalCost: -1 }
    }
  ]);
};

universityUsageSchema.statics.getRealTimeMetrics = function() {
  const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);
  
  return this.aggregate([
    {
      $match: {
        requestTime: { $gte: last24Hours }
      }
    },
    {
      $group: {
        _id: null,
        totalRequests: { $sum: 1 },
        totalCost: { $sum: '$cost.total' },
        totalTokens: { $sum: '$tokensUsed.total' },
        averageLatency: { $avg: '$latency' },
        errorRate: {
          $avg: {
            $cond: [{ $eq: ['$success', false] }, 1, 0]
          }
        },
        premiumUsage: {
          $sum: {
            $cond: [{ $eq: ['$modelTier', 'premium'] }, 1, 0]
          }
        }
      }
    }
  ]);
};

module.exports = mongoose.model('UniversityUsage', universityUsageSchema);