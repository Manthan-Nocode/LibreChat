const mongoose = require('mongoose');

const companySchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  domain: { type: String, required: true, unique: true },
  adminUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  settings: {
    budgetLimit: { type: Number, default: 100000 },
    quotaLimit: { type: Number, default: 1000000 },
    enabledModels: [{ type: String }],
    complianceLevel: { type: String, enum: ['basic', 'standard', 'enterprise'], default: 'standard' },
    autoAssignUsers: { type: Boolean, default: true }
  },
  branding: {
    appTitle: { type: String, default: 'LibreChat' },
    companyName: { type: String },
    logo: { type: String },
    favicon: { type: String },
    primaryColor: { type: String, default: '#10a37f' },
    secondaryColor: { type: String },
    headerText: { type: String },
    footerText: { type: String }
  },
  businessUnits: [{ type: String }],
  status: { type: String, enum: ['active', 'suspended', 'trial'], default: 'trial' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
}, {
  timestamps: true,
  collection: 'companies'
});

module.exports = mongoose.model('Company', companySchema);