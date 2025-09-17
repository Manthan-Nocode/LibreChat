const mongoose = require('mongoose');
require('dotenv').config();

// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/LibreChat');

const { UniversityUsage } = require('./models/university');

async function createTestUsageData() {
  try {
    // Create some test usage data for the last 24 hours
    const testData = [
      {
        userId: new mongoose.Types.ObjectId('68a7b61db07fe80391469c47'),
        sessionId: 'test-session-001',
        conversationId: new mongoose.Types.ObjectId(), // Random ObjectId
        model: 'gpt-5-nano',
        tokensUsed: {
          input: 150,
          output: 200,
          total: 350
        },
        cost: {
          input: 0.15,
          output: 0.20,
          total: 0.35
        },
        modelTier: 'cost-optimized',
        department: 'Computer Science',
        userRole: 'admin',
        requestTime: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
        responseTime: new Date(Date.now() - 2 * 60 * 60 * 1000 + 1500),
        latency: 1500,
        success: true
      },
      {
        userId: new mongoose.Types.ObjectId('68a7b61db07fe80391469c47'),
        sessionId: 'test-session-002',
        conversationId: new mongoose.Types.ObjectId(), // Random ObjectId
        model: 'gpt-5-nano',
        tokensUsed: {
          input: 100,
          output: 150,
          total: 250
        },
        cost: {
          input: 0.10,
          output: 0.15,
          total: 0.25
        },
        modelTier: 'cost-optimized',
        department: 'Computer Science',
        userRole: 'admin',
        requestTime: new Date(Date.now() - 1 * 60 * 60 * 1000), // 1 hour ago
        responseTime: new Date(Date.now() - 1 * 60 * 60 * 1000 + 2000),
        latency: 2000,
        success: true
      },
      {
        userId: new mongoose.Types.ObjectId('68a7b61db07fe80391469c47'),
        sessionId: 'test-session-003',
        conversationId: new mongoose.Types.ObjectId(), // Random ObjectId
        model: 'gpt-4o-mini',
        tokensUsed: {
          input: 200,
          output: 300,
          total: 500
        },
        cost: {
          input: 0.20,
          output: 0.30,
          total: 0.50
        },
        modelTier: 'cost-optimized',
        department: 'Computer Science',
        userRole: 'admin',
        requestTime: new Date(Date.now() - 30 * 60 * 1000), // 30 minutes ago
        responseTime: new Date(Date.now() - 30 * 60 * 1000 + 1000),
        latency: 1000,
        success: true
      }
    ];

    console.log('Creating test UniversityUsage data...');
    const results = await UniversityUsage.insertMany(testData);
    console.log(`Successfully created ${results.length} test usage records`);

    // Close connection
    await mongoose.disconnect();
    console.log('Database connection closed');
  } catch (error) {
    console.error('Error creating test data:', error);
    process.exit(1);
  }
}

createTestUsageData();