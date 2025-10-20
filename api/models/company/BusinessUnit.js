const mongoose = require('mongoose');

const businessUnitSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  name: { type: String, required: true },
  code: { type: String, required: true },
  head: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  budgetAllocation: { type: Number, default: 0 },
  quotaLimits: {
    monthly: { type: Number, default: 10000 },
    daily: { type: Number, default: 1000 },
    perUser: { type: Number, default: 100 }
  },
  settings: {
    allowedModels: [String],
    enabledFeatures: [String],
    complianceRequirements: [String]
  },
  metrics: {
    totalUsers: { type: Number, default: 0 },
    activeUsers: { type: Number, default: 0 },
    totalSpent: { type: Number, default: 0 },
    totalTokens: { type: Number, default: 0 }
  },
  status: { type: String, enum: ['active', 'inactive', 'suspended'], default: 'active' }
}, {
  timestamps: true,
  collection: 'businessUnits'
});

module.exports = mongoose.model('BusinessUnit', businessUnitSchema);