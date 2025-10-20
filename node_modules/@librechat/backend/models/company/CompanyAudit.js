const mongoose = require('mongoose');

// Extension Labs Audit Log Schema
const companyAuditSchema = new mongoose.Schema({
  // Basic audit information
  action: {
    type: String,
    required: true,
    enum: [
      'user_created', 'user_updated', 'user_deleted', 'user_role_changed',
      'budget_created', 'budget_updated', 'budget_exceeded', 'budget_frozen',
      'quota_updated', 'quota_exceeded', 'usage_tracked',
      'login_attempt', 'login_success', 'login_failure', 'logout',
      'api_request', 'api_error', 'system_config_changed',
      'compliance_violation', 'security_incident', 'data_export',
      'compliance_report_generated',
      // AI Activity Tracking actions for Compliance
      'ai_chat_request', 'ai_chat_response', 'ai_conversation_created',
      'ai_conversation_renamed', 'ai_conversation_deleted', 'ai_conversation_archived',
      'file_uploaded', 'file_processed', 'rag_query_executed',
      'web_search_executed', 'artifact_created', 'image_generated',
      'tool_executed'
    ]
  },
  resource: {
    type: String,
    required: true,
    enum: [
      'User Management', 'Budget Management', 'Quota Management',
      'Authentication', 'API', 'System Configuration',
      'Compliance', 'Security', 'Data Export',
      // AI Activity resources
      'AI Chat', 'Conversations', 'File Management', 'RAG System',
      'Web Search', 'Artifacts', 'Image Generation', 'Tools & Plugins'
    ]
  },
  result: {
    type: String,
    required: true,
    enum: ['success', 'failure', 'warning', 'error']
  },
  
  // User and session information
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  userEmail: {
    type: String,
    required: false
  },
  userRole: {
    type: String,
    enum: [
      'student', 'faculty', 'admin', 'system',
      // Add system roles from User model
      'SUPER_ADMIN', 'ADMIN', 'C_LEVEL', 'MANAGER', 'EMPLOYEE', 'USER'
    ],
    required: false
  },
  
  // Request details
  ipAddress: {
    type: String,
    required: false
  },
  userAgent: {
    type: String,
    required: false
  },
  sessionId: {
    type: String,
    required: false
  },
  
  // Action details and metadata
  details: {
    type: String,
    required: true
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    required: false
  },
  
  // Target resource information
  targetUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  targetResource: {
    type: String,
    required: false
  },
  targetResourceId: {
    type: String,
    required: false
  },
  
  // Risk and compliance
  riskLevel: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'low'
  },
  complianceFlags: [{
    type: String,
    enum: [
      // Original compliance flags
      'gdpr', 'ferpa', 'hipaa', 'data_retention', 'privacy', 'security',
      // AI activity tracking flags (from aiActivityTracker.js)
      'ai_usage', 'cost_tracking', 'data_processing',
      'file_upload', 'data_privacy', 'file_processing',
      'document_access', 'data_retrieval',
      'external_access', 'web_search',
      'artifact_creation', 'content_generation',
      'image_generation', 'tool_usage',
      'conversation_management'
    ]
  }],
  
  // Additional context
  businessUnit: {
    type: String,
    required: false
  },
  errorCode: {
    type: String,
    required: false
  },
  requestId: {
    type: String,
    required: false
  }
}, {
  timestamps: true,
  // Automatic expiration after 2 years for compliance
  expires: 2 * 365 * 24 * 60 * 60 // 2 years in seconds
});

// Indexes for efficient querying
companyAuditSchema.index({ action: 1, createdAt: -1 });
companyAuditSchema.index({ userId: 1, createdAt: -1 });
companyAuditSchema.index({ userEmail: 1, createdAt: -1 });
companyAuditSchema.index({ resource: 1, createdAt: -1 });
companyAuditSchema.index({ result: 1, createdAt: -1 });
companyAuditSchema.index({ riskLevel: 1, createdAt: -1 });
companyAuditSchema.index({ ipAddress: 1, createdAt: -1 });
companyAuditSchema.index({ createdAt: 1 }); // For time-based queries and cleanup

// Static method to log audit events
companyAuditSchema.statics.logEvent = async function(eventData) {
  try {
    const auditLog = new this({
      action: eventData.action,
      resource: eventData.resource,
      result: eventData.result || 'success',
      userId: eventData.userId,
      userEmail: eventData.userEmail,
      userRole: eventData.userRole,
      ipAddress: eventData.ipAddress,
      userAgent: eventData.userAgent,
      sessionId: eventData.sessionId,
      details: eventData.details,
      metadata: eventData.metadata,
      targetUserId: eventData.targetUserId,
      targetResource: eventData.targetResource,
      targetResourceId: eventData.targetResourceId,
      riskLevel: eventData.riskLevel || 'low',
      complianceFlags: eventData.complianceFlags || [],
      businessUnit: eventData.businessUnit,
      errorCode: eventData.errorCode,
      requestId: eventData.requestId
    });
    
    await auditLog.save();
    return auditLog;
  } catch (error) {
    console.error('Failed to log audit event:', error);
    return null;
  }
};

// Static method to get compliance summary
companyAuditSchema.statics.getComplianceSummary = async function(startDate, endDate) {
  const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // Last 30 days
  const end = endDate || new Date();
  
  const [
    totalLogs,
    violations,
    riskBreakdown,
    recentActivity
  ] = await Promise.all([
    this.countDocuments({
      createdAt: { $gte: start, $lte: end }
    }),
    this.countDocuments({
      createdAt: { $gte: start, $lte: end },
      $or: [
        { result: 'failure' },
        { result: 'error' },
        { riskLevel: { $in: ['high', 'critical'] } }
      ]
    }),
    this.aggregate([
      {
        $match: {
          createdAt: { $gte: start, $lte: end }
        }
      },
      {
        $group: {
          _id: '$riskLevel',
          count: { $sum: 1 }
        }
      }
    ]),
    this.find({
      createdAt: { $gte: start, $lte: end },
      result: { $ne: 'success' }
    }).sort({ createdAt: -1 }).limit(10)
  ]);
  
  // Calculate compliance score (100 - violation percentage)
  const complianceScore = totalLogs > 0 ? Math.max(0, 100 - Math.round((violations / totalLogs) * 100)) : 100;
  
  return {
    totalAuditLogs: totalLogs,
    activeViolations: violations,
    complianceScore: complianceScore,
    lastAuditDate: new Date().toISOString(),
    riskBreakdown: riskBreakdown.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {}),
    recentActivity: recentActivity
  };
};

// Static method to get recent audit logs with filters
companyAuditSchema.statics.getRecentLogs = function(options = {}) {
  const {
    limit = 50,
    offset = 0,
    action,
    resource,
    result,
    riskLevel,
    userId,
    startDate,
    endDate,
    search
  } = options;
  
  let query = {};
  
  // Add filters
  if (action) query.action = action;
  if (resource) query.resource = resource;
  if (result) query.result = result;
  if (riskLevel) query.riskLevel = riskLevel;
  if (userId) query.userId = userId;
  
  // Date range
  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) query.createdAt.$lte = new Date(endDate);
  }
  
  // Text search
  if (search) {
    query.$or = [
      { details: { $regex: search, $options: 'i' } },
      { userEmail: { $regex: search, $options: 'i' } },
      { action: { $regex: search, $options: 'i' } }
    ];
  }
  
  return this.find(query)
    .populate('userId', 'name email')
    .populate('targetUserId', 'name email')
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit);
};

module.exports = mongoose.model('CompanyAudit', companyAuditSchema);