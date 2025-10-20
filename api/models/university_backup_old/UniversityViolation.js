const mongoose = require('mongoose');

// University Compliance Violation Schema
const universityViolationSchema = new mongoose.Schema({
  // Basic violation information
  violationType: {
    type: String,
    required: true,
    enum: [
      'quota_exceeded', 'budget_exceeded', 'unauthorized_access',
      'policy_violation', 'security_breach', 'data_misuse',
      'system_abuse', 'compliance_failure', 'audit_failure'
    ]
  },
  severity: {
    type: String,
    required: true,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  status: {
    type: String,
    required: true,
    enum: ['open', 'investigating', 'resolved', 'dismissed', 'escalated'],
    default: 'open'
  },
  
  // User information
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  userEmail: {
    type: String,
    required: false
  },
  department: {
    type: String,
    required: false
  },
  userRole: {
    type: String,
    enum: ['student', 'faculty', 'admin'],
    required: false
  },
  
  // Violation details
  title: {
    type: String,
    required: true,
    maxlength: 200
  },
  description: {
    type: String,
    required: true,
    maxlength: 1000
  },
  evidence: {
    auditLogIds: [{ 
      type: mongoose.Schema.Types.ObjectId, 
      ref: 'UniversityAudit' 
    }],
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      required: false
    }
  },
  
  // Context and impact
  impactAssessment: {
    dataExposed: { type: Boolean, default: false },
    systemCompromised: { type: Boolean, default: false },
    costImpact: { type: Number, default: 0 }, // in USD
    usersAffected: { type: Number, default: 1 },
    complianceRisks: [{
      type: String,
      enum: ['gdpr', 'ferpa', 'hipaa', 'sox', 'privacy', 'security']
    }]
  },
  
  // Investigation and resolution
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  investigationNotes: [{
    timestamp: { type: Date, default: Date.now },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: String
  }],
  resolutionDetails: {
    resolvedAt: { type: Date },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resolution: String,
    preventiveActions: [String]
  },
  
  // System tracking
  detectionMethod: {
    type: String,
    enum: ['automated', 'manual_review', 'user_report', 'system_alert'],
    default: 'automated'
  },
  relatedIncidents: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'UniversityViolation'
  }],
  
  // Escalation
  escalationLevel: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },
  escalatedAt: { type: Date },
  escalatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  
  // Due dates and SLA
  dueDate: { type: Date },
  slaBreached: { type: Boolean, default: false }
}, {
  timestamps: true,
  // Keep violations for 7 years for compliance
  expires: 7 * 365 * 24 * 60 * 60 // 7 years in seconds
});

// Indexes for efficient querying
universityViolationSchema.index({ status: 1, createdAt: -1 });
universityViolationSchema.index({ severity: 1, status: 1 });
universityViolationSchema.index({ userId: 1, createdAt: -1 });
universityViolationSchema.index({ violationType: 1, createdAt: -1 });
universityViolationSchema.index({ department: 1, createdAt: -1 });
universityViolationSchema.index({ dueDate: 1, status: 1 });
universityViolationSchema.index({ createdAt: 1 });

// Pre-save middleware to set due dates based on severity
universityViolationSchema.pre('save', function(next) {
  if (this.isNew && !this.dueDate) {
    const now = new Date();
    switch(this.severity) {
      case 'critical':
        this.dueDate = new Date(now.getTime() + 4 * 60 * 60 * 1000); // 4 hours
        break;
      case 'high':
        this.dueDate = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours
        break;
      case 'medium':
        this.dueDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days
        break;
      case 'low':
        this.dueDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days
        break;
    }
  }
  
  // Check if SLA is breached
  if (this.dueDate && new Date() > this.dueDate && this.status !== 'resolved') {
    this.slaBreached = true;
  }
  
  next();
});

// Static method to create violation from audit log
universityViolationSchema.statics.createFromAuditLog = async function(auditLog, violationDetails) {
  try {
    const violation = new this({
      violationType: violationDetails.violationType,
      severity: violationDetails.severity || 'medium',
      title: violationDetails.title,
      description: violationDetails.description,
      userId: auditLog.userId,
      userEmail: auditLog.userEmail,
      department: auditLog.department,
      userRole: auditLog.userRole,
      evidence: {
        auditLogIds: [auditLog._id],
        metadata: auditLog.metadata
      },
      impactAssessment: violationDetails.impactAssessment || {},
      detectionMethod: 'automated'
    });
    
    await violation.save();
    return violation;
  } catch (error) {
    console.error('Failed to create violation from audit log:', error);
    return null;
  }
};

// Static method to get active violations summary
universityViolationSchema.statics.getActiveSummary = function() {
  return this.aggregate([
    {
      $match: {
        status: { $in: ['open', 'investigating', 'escalated'] }
      }
    },
    {
      $group: {
        _id: {
          severity: '$severity',
          status: '$status'
        },
        count: { $sum: 1 },
        overdueCounts: {
          $sum: { $cond: ['$slaBreached', 1, 0] }
        }
      }
    }
  ]);
};

// Static method to get violations with filters
universityViolationSchema.statics.getViolations = function(options = {}) {
  const {
    limit = 25,
    offset = 0,
    status,
    severity,
    violationType,
    department,
    userId,
    startDate,
    endDate,
    search
  } = options;
  
  let query = {};
  
  // Add filters
  if (status) query.status = status;
  if (severity) query.severity = severity;
  if (violationType) query.violationType = violationType;
  if (department) query.department = department;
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
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { userEmail: { $regex: search, $options: 'i' } }
    ];
  }
  
  return this.find(query)
    .populate('userId', 'name email')
    .populate('assignedTo', 'name email')
    .populate('evidence.auditLogIds')
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit);
};

// Instance method to add investigation note
universityViolationSchema.methods.addInvestigationNote = async function(authorId, note) {
  this.investigationNotes.push({
    timestamp: new Date(),
    author: authorId,
    note: note
  });
  return await this.save();
};

// Instance method to resolve violation
universityViolationSchema.methods.resolve = async function(resolvedBy, resolution, preventiveActions = []) {
  this.status = 'resolved';
  this.resolutionDetails = {
    resolvedAt: new Date(),
    resolvedBy: resolvedBy,
    resolution: resolution,
    preventiveActions: preventiveActions
  };
  return await this.save();
};

module.exports = mongoose.model('UniversityViolation', universityViolationSchema);