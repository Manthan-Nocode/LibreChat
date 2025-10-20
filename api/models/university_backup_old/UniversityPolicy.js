const mongoose = require('mongoose');

// University Compliance Policy Schema
const universityPolicySchema = new mongoose.Schema({
  // Basic policy information
  name: {
    type: String,
    required: true,
    maxlength: 200
  },
  policyId: {
    type: String,
    required: true,
    unique: true,
    uppercase: true
  },
  category: {
    type: String,
    required: true,
    enum: [
      'data_usage', 'privacy', 'security', 'access_control',
      'budget_management', 'quota_management', 'user_conduct',
      'api_usage', 'system_security', 'compliance', 'audit'
    ]
  },
  status: {
    type: String,
    required: true,
    enum: ['draft', 'active', 'deprecated', 'archived'],
    default: 'draft'
  },
  
  // Policy content
  description: {
    type: String,
    required: true,
    maxlength: 1000
  },
  content: {
    type: String,
    required: true,
    maxlength: 10000
  },
  objectives: [String],
  scope: {
    appliesTo: [{
      type: String,
      enum: ['all_users', 'students', 'faculty', 'admins', 'specific_departments']
    }],
    departments: [String],
    excludedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  
  // Rules and enforcement
  rules: [{
    ruleId: String,
    title: String,
    description: String,
    mandatory: { type: Boolean, default: true },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium'
    }
  }],
  
  // Compliance monitoring
  monitoring: {
    automated: { type: Boolean, default: false },
    frequency: {
      type: String,
      enum: ['continuous', 'daily', 'weekly', 'monthly', 'quarterly'],
      default: 'monthly'
    },
    alertThresholds: {
      violationCount: { type: Number, default: 5 },
      timeframe: { type: String, default: 'monthly' }
    }
  },
  
  // Versioning and lifecycle
  version: {
    type: String,
    required: true,
    default: '1.0'
  },
  previousVersions: [{
    version: String,
    archivedAt: Date,
    changes: String
  }],
  
  // Approval and workflow
  approval: {
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending'
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: Date,
    reviewedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    reviewComments: [{
      reviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      comment: String,
      timestamp: { type: Date, default: Date.now }
    }]
  },
  
  // Effective dates
  effectiveFrom: {
    type: Date,
    required: true
  },
  effectiveUntil: {
    type: Date,
    required: false
  },
  reviewDue: {
    type: Date,
    required: true
  },
  
  // Ownership and management
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  stakeholders: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  
  // Related policies and dependencies
  relatedPolicies: [{
    policyId: { type: mongoose.Schema.Types.ObjectId, ref: 'UniversityPolicy' },
    relationship: {
      type: String,
      enum: ['supersedes', 'supplements', 'references', 'conflicts_with']
    }
  }],
  
  // Metrics and compliance tracking
  metrics: {
    totalViolations: { type: Number, default: 0 },
    activeViolations: { type: Number, default: 0 },
    complianceRate: { type: Number, default: 100 }, // Percentage
    lastViolationDate: Date,
    averageResolutionTime: { type: Number, default: 0 } // in hours
  },
  
  // Training and awareness
  trainingRequired: { type: Boolean, default: false },
  trainingMaterials: [{
    title: String,
    url: String,
    type: {
      type: String,
      enum: ['document', 'video', 'quiz', 'presentation']
    }
  }],
  
  // External compliance frameworks
  complianceFrameworks: [{
    framework: {
      type: String,
      enum: ['gdpr', 'ferpa', 'hipaa', 'sox', 'iso27001', 'nist', 'custom']
    },
    requirement: String,
    mappedControls: [String]
  }]
}, {
  timestamps: true
});

// Indexes for efficient querying
universityPolicySchema.index({ status: 1, category: 1 });
universityPolicySchema.index({ effectiveFrom: 1, effectiveUntil: 1 });
universityPolicySchema.index({ reviewDue: 1, status: 1 });
universityPolicySchema.index({ category: 1, status: 1 });
universityPolicySchema.index({ owner: 1 });

// Pre-save middleware to set review due date
universityPolicySchema.pre('save', function(next) {
  if (this.isNew && !this.reviewDue) {
    const oneYear = new Date();
    oneYear.setFullYear(oneYear.getFullYear() + 1);
    this.reviewDue = oneYear;
  }
  next();
});

// Virtual for checking if policy is overdue for review
universityPolicySchema.virtual('isOverdueForReview').get(function() {
  return this.reviewDue && new Date() > this.reviewDue && this.status === 'active';
});

// Virtual for checking if policy is currently effective
universityPolicySchema.virtual('isEffective').get(function() {
  const now = new Date();
  const effective = this.effectiveFrom <= now && 
                   (!this.effectiveUntil || this.effectiveUntil >= now) &&
                   this.status === 'active';
  return effective;
});

// Static method to get active policies for a user/role
universityPolicySchema.statics.getActivePoliciesFor = function(userRole, department = null) {
  const now = new Date();
  
  let scopeQuery = {
    $or: [
      { 'scope.appliesTo': 'all_users' },
      { 'scope.appliesTo': userRole }
    ]
  };
  
  // Add department-specific scope if provided
  if (department) {
    scopeQuery.$or.push({
      'scope.appliesTo': 'specific_departments',
      'scope.departments': department
    });
  }
  
  return this.find({
    status: 'active',
    effectiveFrom: { $lte: now },
    $or: [
      { effectiveUntil: { $exists: false } },
      { effectiveUntil: { $gte: now } }
    ],
    ...scopeQuery
  }).populate('owner', 'name email');
};

// Static method to get policies due for review
universityPolicySchema.statics.getPoliciesDueForReview = function(daysAhead = 30) {
  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + daysAhead);
  
  return this.find({
    status: 'active',
    reviewDue: { $lte: futureDate }
  }).populate('owner', 'name email');
};

// Static method to get policy compliance summary
universityPolicySchema.statics.getComplianceSummary = async function() {
  const [
    totalPolicies,
    activePolicies,
    overdueReviews,
    totalViolations,
    categoryBreakdown
  ] = await Promise.all([
    this.countDocuments({}),
    this.countDocuments({ status: 'active' }),
    this.countDocuments({
      status: 'active',
      reviewDue: { $lt: new Date() }
    }),
    this.aggregate([
      { $group: { _id: null, total: { $sum: '$metrics.totalViolations' } } }
    ]),
    this.aggregate([
      {
        $match: { status: 'active' }
      },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
          totalViolations: { $sum: '$metrics.totalViolations' }
        }
      }
    ])
  ]);
  
  return {
    totalPolicies,
    activePolicies,
    overdueReviews,
    totalViolations: totalViolations[0]?.total || 0,
    categoryBreakdown
  };
};

// Instance method to update violation metrics
universityPolicySchema.methods.updateViolationMetrics = async function(newViolation = false) {
  if (newViolation) {
    this.metrics.totalViolations += 1;
    this.metrics.activeViolations += 1;
    this.metrics.lastViolationDate = new Date();
  }
  
  // Calculate compliance rate
  // This would typically come from actual violation data analysis
  this.metrics.complianceRate = Math.max(0, 100 - (this.metrics.activeViolations * 2));
  
  await this.save();
};

// Instance method to create new version
universityPolicySchema.methods.createNewVersion = async function(changes, newContent) {
  // Archive current version
  this.previousVersions.push({
    version: this.version,
    archivedAt: new Date(),
    changes: changes
  });
  
  // Update version number
  const versionParts = this.version.split('.');
  const majorVersion = parseInt(versionParts[0]);
  const minorVersion = parseInt(versionParts[1] || 0);
  
  this.version = `${majorVersion}.${minorVersion + 1}`;
  this.content = newContent;
  this.approval.status = 'pending';
  this.updatedAt = new Date();
  
  await this.save();
  return this;
};

module.exports = mongoose.model('UniversityPolicy', universityPolicySchema);