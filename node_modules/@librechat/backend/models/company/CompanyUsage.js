const mongoose = require('mongoose');

const companyUsageSchema = new mongoose.Schema({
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
  endpoint: {
    type: String,
    required: false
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
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed, // Flexible schema for different tracking types
    required: false
    // Supports:
    // - File uploads: { fileName, fileSize, fileType, filePath, fileId, uploadType, etc. }
    // - Document processing: { documentId, documentName, chunkCount, vectorStoreId, etc. }
    // - AI requests: { provider, region, cacheHit, etc. }
  }
}, {
  timestamps: true,
  collection: 'companyusages', // ✅ Explicit collection name
  // Automatic expiration after 30 days for GDPR compliance
  expires: 30 * 24 * 60 * 60 // 30 days in seconds
});

// Indexes for efficient querying
companyUsageSchema.index({ userId: 1, requestTime: -1 });
companyUsageSchema.index({ model: 1, requestTime: -1 });
companyUsageSchema.index({ businessUnit: 1, requestTime: -1 });
companyUsageSchema.index({ userRole: 1, requestTime: -1 });
companyUsageSchema.index({ requestTime: 1 }); // For time-based queries
companyUsageSchema.index({ 'cost.total': 1, requestTime: -1 }); // For cost analysis
companyUsageSchema.index({ 'metadata.fileSize': 1 }); // For file analytics
companyUsageSchema.index({ 'metadata.fileId': 1 }); // For file lookups

// Virtual for calculating session duration
companyUsageSchema.virtual('duration').get(function() {
  if (this.responseTime && this.requestTime) {
    return this.responseTime - this.requestTime;
  }
  return null;
});

// Static methods for analytics
companyUsageSchema.statics.getCostByUser = function(userId, startDate, endDate) {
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

companyUsageSchema.statics.getBusinessUnitUsage = function(businessUnit, startDate, endDate) {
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

companyUsageSchema.statics.getRealTimeMetrics = function() {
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

module.exports = mongoose.model('CompanyUsage', companyUsageSchema);