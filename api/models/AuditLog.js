const mongoose = require('mongoose');

/**
 * Audit Log Schema
 * Tracks all critical admin and system actions for security compliance
 */
const auditLogSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  userEmail: {
    type: String,
    required: true
  },
  userRole: {
    type: String,
    required: true
  },
  action: {
    type: String,
    required: true,
    enum: [
      // User Management
      'USER_CREATED',
      'USER_UPDATED',
      'USER_DELETED',
      'USER_ROLE_CHANGED',
      'USER_SUSPENDED',
      'USER_REACTIVATED',
      
      // Department Management
      'DEPARTMENT_CREATED',
      'DEPARTMENT_UPDATED',
      'DEPARTMENT_DELETED',
      'DEPARTMENT_ASSIGNED',
      
      // Budget Management
      'BUDGET_CREATED',
      'BUDGET_UPDATED',
      'BUDGET_DELETED',
      'BUDGET_APPROVED',
      'BUDGET_REJECTED',
      
      // API Management
      'API_ENDPOINT_CREATED',
      'API_ENDPOINT_UPDATED',
      'API_ENDPOINT_DELETED',
      'API_RATE_LIMIT_CHANGED',
      
      // System Actions
      'SYSTEM_CONFIG_CHANGED',
      'SECURITY_SETTINGS_MODIFIED',
      'DATA_EXPORT',
      'DATA_IMPORT',
      'LOGIN_ATTEMPT',
      'LOGIN_SUCCESS',
      'LOGIN_FAILURE',
      
      // Compliance
      'COMPLIANCE_CHECK',
      'AUDIT_LOG_VIEWED',
      'SENSITIVE_DATA_ACCESSED'
    ]
  },
  resourceType: {
    type: String,
    required: true,
    enum: ['USER', 'DEPARTMENT', 'BUDGET', 'API_ENDPOINT', 'SYSTEM', 'COMPLIANCE', 'AUDIT_LOG']
  },
  resourceId: {
    type: mongoose.Schema.Types.ObjectId,
    required: false
  },
  description: {
    type: String,
    required: true
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  ipAddress: {
    type: String,
    required: [true, 'IP address is required'],
    validate: {
      validator: function(ip) {
        if (!ip) return false;
        // Basic IP address validation (IPv4 and IPv6)
        const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
        const ipv6Regex = /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/;
        return ipv4Regex.test(ip) || ipv6Regex.test(ip) || ip === '127.0.0.1' || ip === '::1';
      },
      message: 'Please provide a valid IP address'
    }
  },
  userAgent: {
    type: String,
    maxlength: [500, 'User agent cannot exceed 500 characters'],
    trim: true
  },
  sessionId: {
    type: String,
    maxlength: [100, 'Session ID cannot exceed 100 characters'],
    trim: true
  },
  result: {
    type: String,
    enum: ['SUCCESS', 'FAILURE', 'ERROR'],
    default: 'SUCCESS'
  },
  errorMessage: {
    type: String
  },
  severity: {
    type: String,
    enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
    default: 'MEDIUM'
  },
  // Compliance fields
  requiresInvestigation: {
    type: Boolean,
    default: false
  },
  investigationNotes: {
    type: String
  },
  investigatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  investigationDate: {
    type: Date
  }
}, {
  timestamps: true,
  toJSON: {
    transform: (doc, ret) => {
      delete ret.__v;
      return ret;
    }
  }
});

// Indexes for performance
auditLogSchema.index({ userId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ resourceType: 1, resourceId: 1, createdAt: -1 });
auditLogSchema.index({ result: 1, createdAt: -1 });
auditLogSchema.index({ severity: 1, createdAt: -1 });
auditLogSchema.index({ requiresInvestigation: 1, createdAt: -1 });
auditLogSchema.index({ userEmail: 1, createdAt: -1 });
auditLogSchema.index({ userRole: 1, createdAt: -1 });
auditLogSchema.index({ ipAddress: 1, createdAt: -1 });
auditLogSchema.index({ sessionId: 1, createdAt: -1 });
auditLogSchema.index({ investigatedBy: 1, investigationDate: -1 });
auditLogSchema.index({ createdAt: -1 }); // For sorting by creation date

// Compound indexes for common queries
auditLogSchema.index({ 
  userId: 1, 
  action: 1, 
  createdAt: -1 
});

auditLogSchema.index({ 
  resourceType: 1, 
  action: 1, 
  createdAt: -1 
});

auditLogSchema.index({ 
  severity: 1, 
  result: 1, 
  createdAt: -1 
});

auditLogSchema.index({ 
  userRole: 1, 
  action: 1, 
  createdAt: -1 
});

auditLogSchema.index({ 
  requiresInvestigation: 1, 
  severity: 1, 
  createdAt: -1 
});

auditLogSchema.index({ 
  ipAddress: 1, 
  action: 1, 
  createdAt: -1 
});

auditLogSchema.index({ 
  createdAt: -1, 
  result: 1 
});

// Indexes for security monitoring
auditLogSchema.index({ 
  action: 1, 
  result: 'FAILURE', 
  createdAt: -1 
});

auditLogSchema.index({ 
  severity: { $in: ['HIGH', 'CRITICAL'] }, 
  createdAt: -1 
});

auditLogSchema.index({ 
  requiresInvestigation: true, 
  investigationDate: { $exists: false }, 
  createdAt: -1 
});

// Indexes for compliance reporting
auditLogSchema.index({ 
  action: 1, 
  userRole: 1, 
  createdAt: -1 
});

auditLogSchema.index({ 
  resourceType: 1, 
  userRole: 1, 
  createdAt: -1 
});

// Indexes for investigation tracking
auditLogSchema.index({ 
  investigatedBy: 1, 
  requiresInvestigation: 1, 
  createdAt: -1 
});

auditLogSchema.index({ 
  investigationDate: -1, 
  requiresInvestigation: 1 
});

// Text index for searching
auditLogSchema.index({ 
  action: 'text', 
  resourceType: 'text', 
  description: 'text',
  userEmail: 'text',
  errorMessage: 'text',
  investigationNotes: 'text'
}, {
  weights: {
    action: 3,
    resourceType: 2,
    description: 2,
    userEmail: 1,
    errorMessage: 1,
    investigationNotes: 1
  },
  name: 'audit_search_index'
});

// Partial index for failed login attempts
auditLogSchema.index({ 
  action: 'LOGIN_FAILURE', 
  ipAddress: 1, 
  createdAt: -1 
}, {
  partialFilterExpression: { 
    action: 'LOGIN_FAILURE'
  }
});

// Partial index for security events
auditLogSchema.index({ 
  severity: { $in: ['HIGH', 'CRITICAL'] }, 
  action: 1, 
  createdAt: -1 
}, {
  partialFilterExpression: { 
    severity: { $in: ['HIGH', 'CRITICAL'] }
  }
});

// Partial index for uninvestigated events
auditLogSchema.index({ 
  requiresInvestigation: true, 
  createdAt: -1 
}, {
  partialFilterExpression: { 
    requiresInvestigation: true,
    investigationDate: { $exists: false }
  }
});

// TTL index for automatic cleanup (optional - adjust based on retention policy)
// auditLogSchema.index({ createdAt: 1 }, { 
//   expireAfterSeconds: 365 * 24 * 60 * 60, // 1 year for regular logs
//   partialFilterExpression: { 
//     severity: { $in: ['LOW', 'MEDIUM'] },
//     requiresInvestigation: false
//   }
// });

// TTL index for security logs (longer retention)
// auditLogSchema.index({ createdAt: 1 }, { 
//   expireAfterSeconds: 7 * 365 * 24 * 60 * 60, // 7 years for security logs
//   partialFilterExpression: { 
//     severity: { $in: ['HIGH', 'CRITICAL'] }
//   }
// });

// Pre-save middleware to validate audit log data
auditLogSchema.pre('validate', function(next) {
  // Validate that investigation fields are consistent
  if (this.requiresInvestigation && !this.investigationNotes) {
    this.invalidate('investigationNotes', 'Investigation notes are required when investigation is flagged');
  }
  
  if (this.investigationDate && !this.investigatedBy) {
    this.invalidate('investigatedBy', 'Investigator must be specified when investigation date is provided');
  }
  
  if (this.investigatedBy && !this.investigationDate) {
    this.invalidate('investigationDate', 'Investigation date is required when investigator is specified');
  }
  
  // Validate that error messages are provided for failed operations
  if (this.result === 'FAILURE' || this.result === 'ERROR') {
    if (!this.errorMessage) {
      this.invalidate('errorMessage', 'Error message is required for failed operations');
    }
  } else {
    if (this.errorMessage) {
      this.invalidate('errorMessage', 'Error message should only be provided for failed operations');
    }
  }
  
  // Validate severity based on action type
  const criticalActions = ['USER_DELETED', 'SYSTEM_CONFIG_CHANGED', 'SECURITY_SETTINGS_MODIFIED'];
  if (criticalActions.includes(this.action) && this.severity === 'LOW') {
    this.invalidate('severity', 'Critical actions must have at least MEDIUM severity');
  }
  
  // Validate that metadata size is reasonable
  const metadataSize = JSON.stringify(this.metadata).length;
  if (metadataSize > 10000) { // 10KB limit
    this.invalidate('metadata', 'Metadata size cannot exceed 10KB');
  }
  
  next();
});

// Static methods
auditLogSchema.statics.logAction = async function(logData) {
  try {
    const auditLog = new this(logData);
    await auditLog.save();
    return auditLog;
  } catch (error) {
    console.error('Failed to create audit log:', error);
    // Don't throw error to prevent blocking main operations
    return null;
  }
};

auditLogSchema.statics.getUserActions = function(userId, limit = 100) {
  return this.find({ userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
};

auditLogSchema.statics.getResourceHistory = function(resourceType, resourceId) {
  return this.find({ resourceType, resourceId })
    .sort({ createdAt: -1 })
    .lean();
};

auditLogSchema.statics.getSecurityEvents = function(severity = 'HIGH', days = 30) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  return this.find({
    severity: { $in: ['HIGH', 'CRITICAL'] },
    createdAt: { $gte: startDate }
  })
  .sort({ createdAt: -1 })
  .lean();
};

const AuditLog = mongoose.model('AuditLog', auditLogSchema);

module.exports = AuditLog;