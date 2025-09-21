const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
  universityId: { type: mongoose.Schema.Types.ObjectId, ref: 'University', required: true },
  name: { type: String, required: true },
  type: {
    type: String,
    enum: ['usage', 'cost', 'compliance', 'performance', 'audit'],
    required: true
  },
  parameters: {
    dateRange: {
      start: Date,
      end: Date
    },
    filters: {
      departments: [String],
      models: [String],
      users: [String],
      status: [String]
    },
    groupBy: [String],
    metrics: [String]
  },
  schedule: {
    frequency: { type: String, enum: ['once', 'daily', 'weekly', 'monthly'], default: 'once' },
    nextRun: Date,
    enabled: { type: Boolean, default: false }
  },
  output: {
    format: { type: String, enum: ['json', 'csv', 'pdf'], default: 'json' },
    destination: String,
  },
  lastRun: {
    timestamp: Date,
    status: String,
    recordCount: Number,
    fileSize: Number,
    duration: Number
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, {
  timestamps: true,
  collection: 'universityReports'
});

module.exports = mongoose.model('UniversityReport', reportSchema);