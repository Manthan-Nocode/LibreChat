const mongoose = require('mongoose');

const universitySchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  domain: { type: String, required: true, unique: true },
  adminUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  settings: {
    budgetLimit: { type: Number, default: 100000 },
    quotaLimit: { type: Number, default: 1000000 },
    enabledModels: [{ type: String }],
    complianceLevel: { type: String, enum: ['basic', 'standard', 'enterprise'], default: 'standard' }
  },
  status: { type: String, enum: ['active', 'suspended', 'trial'], default: 'trial' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
}, {
  timestamps: true,
  collection: 'universities'
});

module.exports = mongoose.model('University', universitySchema);