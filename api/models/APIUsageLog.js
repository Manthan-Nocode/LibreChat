const mongoose = require('mongoose');

const apiUsageLogSchema = new mongoose.Schema({
  // Core identification
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false,
    index: true
  },
  sessionId: {
    type: String,
    index: true
  },
  requestId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  
  // API call details
  endpoint: {
    type: String,
    required: true,
    index: true
  },
  method: {
    type: String,
    required: true,
    enum: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS']
  },
  apiCategory: {
    type: String,
    enum: ['chat', 'search', 'file', 'tts', 'stt', 'mcp', 'admin', 'auth', 'assistant', 'agent', 'artifact', 'other'],
    required: true,
    index: true
  },
  
  // Performance metrics
  responseTime: {
    type: Number,
    min: 0
  },
  statusCode: {
    type: Number,
    index: true
  },
  success: {
    type: Boolean,
    default: true,
    index: true
  },
  errorMessage: String,
  
  // Resource consumption
  tokensUsed: {
    input: { type: Number, default: 0 },
    output: { type: Number, default: 0 },
    total: { type: Number, default: 0 }
  },
  
  // Cost tracking
  estimatedCost: {
    type: Number,
    default: 0,
    min: 0
  },
  model: {
    type: String,
    index: true
  },
  modelTier: {
    type: String,
    enum: ['premium', 'cost-optimized'],
    index: true
  },
  
  // User context
  department: {
    type: String,
    index: true
  },
  userRole: {
    type: String,
    enum: ['student', 'faculty', 'admin'],
    index: true
  },
  
  // File operations specific
  fileMetadata: {
    filename: String,
    fileSize: Number,
    fileType: String,
    processingTime: Number,
    operation: { type: String, enum: ['upload', 'download', 'delete'] }
  },
  
  // Search specific
  searchMetadata: {
    query: String,
    resultsCount: Number,
    searchType: String,
    indexUsed: String
  },
  
  // Speech operations specific
  speechMetadata: {
    operationType: { type: String, enum: ['tts', 'stt'] },
    textLength: Number,
    audioDuration: Number,
    audioSize: Number,
    voice: String,
    audioFormat: String,
    quality: String
  },
  
  // MCP specific
  mcpMetadata: {
    serverName: String,
    toolName: String,
    operationType: String,
    connectionStatus: String
  },
  
  // Request metadata
  userAgent: String,
  ipAddress: String,
  requestSize: Number,
  responseSize: Number
}, {
  timestamps: true,
  // TTL index - automatically delete records older than 6 months
  index: { createdAt: 1 }, 
  expireAfterSeconds: 15552000 // 6 months in seconds
});

// Compound indexes for efficient querying
apiUsageLogSchema.index({ userId: 1, apiCategory: 1, createdAt: -1 });
apiUsageLogSchema.index({ department: 1, userRole: 1, createdAt: -1 });
apiUsageLogSchema.index({ model: 1, createdAt: -1 });
apiUsageLogSchema.index({ estimatedCost: -1, createdAt: -1 });
apiUsageLogSchema.index({ endpoint: 1, method: 1, createdAt: -1 });
// Index for performance alerts (responseTime + createdAt)
apiUsageLogSchema.index({ responseTime: -1, createdAt: -1 });
// Index for security alerts (error tracking)
apiUsageLogSchema.index({ success: 1, statusCode: 1, createdAt: -1 });

// Static methods for analytics
apiUsageLogSchema.statics.getUsageByCategory = function(startDate, endDate, filters = {}) {
  const matchStage = {
    createdAt: { $gte: startDate, $lte: endDate },
    ...filters
  };
  
  return this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$apiCategory',
        totalRequests: { $sum: 1 },
        successfulRequests: { $sum: { $cond: ['$success', 1, 0] } },
        totalCost: { $sum: '$estimatedCost' },
        avgResponseTime: { $avg: '$responseTime' },
        totalTokens: { $sum: '$tokensUsed.total' }
      }
    },
    { $sort: { totalRequests: -1 } }
  ]);
};

apiUsageLogSchema.statics.getTopUsers = function(startDate, endDate, limit = 10) {
  return this.aggregate([
    { $match: { createdAt: { $gte: startDate, $lte: endDate } } },
    {
      $group: {
        _id: '$userId',
        totalRequests: { $sum: 1 },
        totalCost: { $sum: '$estimatedCost' },
        totalTokens: { $sum: '$tokensUsed.total' },
        avgResponseTime: { $avg: '$responseTime' },
        department: { $first: '$department' },
        userRole: { $first: '$userRole' }
      }
    },
    { $sort: { totalCost: -1 } },
    { $limit: limit }
  ]);
};

apiUsageLogSchema.statics.getDepartmentUsage = function(startDate, endDate) {
  return this.aggregate([
    { $match: { createdAt: { $gte: startDate, $lte: endDate } } },
    {
      $group: {
        _id: '$department',
        totalRequests: { $sum: 1 },
        totalCost: { $sum: '$estimatedCost' },
        totalTokens: { $sum: '$tokensUsed.total' },
        uniqueUsers: { $addToSet: '$userId' },
        avgResponseTime: { $avg: '$responseTime' }
      }
    },
    {
      $addFields: {
        uniqueUserCount: { $size: '$uniqueUsers' }
      }
    },
    {
      $project: {
        totalRequests: 1,
        totalCost: 1,
        totalTokens: 1,
        uniqueUserCount: 1,
        avgResponseTime: 1
      }
    },
    { $sort: { totalCost: -1 } }
  ]);
};

apiUsageLogSchema.statics.getModelUsage = function(startDate, endDate) {
  return this.aggregate([
    { 
      $match: { 
        createdAt: { $gte: startDate, $lte: endDate },
        model: { $exists: true, $ne: null }
      } 
    },
    {
      $group: {
        _id: '$model',
        totalRequests: { $sum: 1 },
        totalCost: { $sum: '$estimatedCost' },
        totalTokens: { $sum: '$tokensUsed.total' },
        avgResponseTime: { $avg: '$responseTime' },
        modelTier: { $first: '$modelTier' }
      }
    },
    { $sort: { totalCost: -1 } }
  ]);
};

apiUsageLogSchema.statics.getHourlyUsage = function(startDate, endDate) {
  return this.aggregate([
    { $match: { createdAt: { $gte: startDate, $lte: endDate } } },
    {
      $group: {
        _id: {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' },
          day: { $dayOfMonth: '$createdAt' },
          hour: { $hour: '$createdAt' }
        },
        totalRequests: { $sum: 1 },
        totalCost: { $sum: '$estimatedCost' },
        avgResponseTime: { $avg: '$responseTime' },
        errorCount: { $sum: { $cond: ['$success', 0, 1] } }
      }
    },
    { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1, '_id.hour': 1 } }
  ]);
};

// Static methods for API monitoring middleware
apiUsageLogSchema.statics.logRequest = async function(logData) {
  try {
    return await this.create(logData);
  } catch (error) {
    console.error('Failed to log API request:', error);
    // Don't throw to prevent blocking API responses
  }
};

apiUsageLogSchema.statics.getEndpointStats = function(endpoint, method, timeRange = '24h') {
  const endDate = new Date();
  const startDate = new Date();
  
  switch (timeRange) {
    case '1h':
      startDate.setHours(startDate.getHours() - 1);
      break;
    case '24h':
      startDate.setHours(startDate.getHours() - 24);
      break;
    case '7d':
      startDate.setDate(startDate.getDate() - 7);
      break;
    case '30d':
      startDate.setDate(startDate.getDate() - 30);
      break;
    default:
      startDate.setHours(startDate.getHours() - 24);
  }
  
  return this.aggregate([
    { $match: { 
      createdAt: { $gte: startDate, $lte: endDate },
      endpoint: endpoint,
      method: method
    }},
    {
      $group: {
        _id: null,
        totalRequests: { $sum: 1 },
        successfulRequests: { $sum: { $cond: ['$success', 1, 0] } },
        avgResponseTime: { $avg: '$responseTime' },
        totalCost: { $sum: '$estimatedCost' },
        minResponseTime: { $min: '$responseTime' },
        maxResponseTime: { $max: '$responseTime' },
        p95ResponseTime: { $percentile: { input: '$responseTime', p: [0.95] } }
      }
    }
  ]);
};

apiUsageLogSchema.statics.getSystemMetrics = function(timeRange = '24h') {
  const endDate = new Date();
  const startDate = new Date();
  
  switch (timeRange) {
    case '1h':
      startDate.setHours(startDate.getHours() - 1);
      break;
    case '24h':
      startDate.setHours(startDate.getHours() - 24);
      break;
    case '7d':
      startDate.setDate(startDate.getDate() - 7);
      break;
    case '30d':
      startDate.setDate(startDate.getDate() - 30);
      break;
    default:
      startDate.setHours(startDate.getHours() - 24);
  }
  
  return this.aggregate([
    { $match: { createdAt: { $gte: startDate, $lte: endDate } } },
    {
      $group: {
        _id: null,
        totalRequests: { $sum: 1 },
        successfulRequests: { $sum: { $cond: ['$success', 1, 0] } },
        totalCost: { $sum: '$estimatedCost' },
        avgResponseTime: { $avg: '$responseTime' },
        errorCount: { $sum: { $cond: ['$success', 0, 1] } },
        uniqueEndpoints: { $addToSet: { endpoint: '$endpoint', method: '$method' } },
        uniqueUsers: { $addToSet: '$userId' }
      }
    },
    {
      $project: {
        totalRequests: 1,
        successfulRequests: 1,
        totalCost: 1,
        avgResponseTime: 1,
        errorCount: 1,
        errorRate: { $divide: ['$errorCount', '$totalRequests'] },
        successRate: { $divide: ['$successfulRequests', '$totalRequests'] },
        uniqueEndpointCount: { $size: '$uniqueEndpoints' },
        uniqueUserCount: { $size: '$uniqueUsers' }
      }
    }
  ]);
};

apiUsageLogSchema.statics.getTopEndpoints = function(timeRange = '24h', limit = 10) {
  const endDate = new Date();
  const startDate = new Date();
  
  switch (timeRange) {
    case '1h':
      startDate.setHours(startDate.getHours() - 1);
      break;
    case '24h':
      startDate.setHours(startDate.getHours() - 24);
      break;
    case '7d':
      startDate.setDate(startDate.getDate() - 7);
      break;
    case '30d':
      startDate.setDate(startDate.getDate() - 30);
      break;
    default:
      startDate.setHours(startDate.getHours() - 24);
  }
  
  return this.aggregate([
    { $match: { createdAt: { $gte: startDate, $lte: endDate } } },
    {
      $group: {
        _id: { endpoint: '$endpoint', method: '$method' },
        totalRequests: { $sum: 1 },
        avgResponseTime: { $avg: '$responseTime' },
        errorCount: { $sum: { $cond: ['$success', 0, 1] } },
        totalCost: { $sum: '$estimatedCost' }
      }
    },
    { $sort: { totalRequests: -1 } },
    { $limit: limit }
  ]);
};

apiUsageLogSchema.statics.getErrorLogs = function(timeRange = '24h', limit = 50) {
  const endDate = new Date();
  const startDate = new Date();
  
  switch (timeRange) {
    case '1h':
      startDate.setHours(startDate.getHours() - 1);
      break;
    case '24h':
      startDate.setHours(startDate.getHours() - 24);
      break;
    case '7d':
      startDate.setDate(startDate.getDate() - 7);
      break;
    case '30d':
      startDate.setDate(startDate.getDate() - 30);
      break;
    default:
      startDate.setHours(startDate.getHours() - 24);
  }
  
  return this.find({
    createdAt: { $gte: startDate, $lte: endDate },
    success: false
  })
  .sort({ createdAt: -1 })
  .limit(limit)
  .select('endpoint method statusCode errorMessage responseTime userId timestamp');
};

module.exports = mongoose.model('APIUsageLog', apiUsageLogSchema);// trigger restart
