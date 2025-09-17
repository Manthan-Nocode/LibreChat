const mongoose = require('mongoose');
require('dotenv').config();

// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/LibreChat');

const { UniversityUsage } = require('./models/university');

async function createMultiDepartmentTestData() {
  try {
    // Get some user IDs from different departments
    const { User } = require('./db/models');
    const users = await User.find({
      department: { $in: ['Computer Science', 'Mathematics', 'Physics', 'Chemistry', 'Biology'] }
    }).limit(5);

    if (users.length < 3) {
      console.log('Not enough users with departments found. Creating test users...');
      // If we don't have enough users, we'll use the same user with different departments
      const testUserId = new mongoose.Types.ObjectId('68a7b61db07fe80391469c47');
      users.push(
        { _id: testUserId, department: 'Computer Science', email: 'user1@example.com' },
        { _id: new mongoose.Types.ObjectId(), department: 'Mathematics', email: 'user2@example.com' },
        { _id: new mongoose.Types.ObjectId(), department: 'Physics', email: 'user3@example.com' },
        { _id: new mongoose.Types.ObjectId(), department: 'Chemistry', email: 'user4@example.com' },
        { _id: new mongoose.Types.ObjectId(), department: 'Biology', email: 'user5@example.com' }
      );
    }

    console.log(`Found ${users.length} users for test data creation`);

    // Create test usage data for multiple departments
    const testData = [
      // Computer Science Department
      {
        userId: users[0]._id,
        sessionId: 'cs-session-001',
        conversationId: new mongoose.Types.ObjectId(),
        model: 'gpt-5-nano',
        tokensUsed: { input: 150, output: 200, total: 350 },
        cost: { input: 0.00, output: 0.01, total: 0.01 },
        modelTier: 'cost-optimized',
        department: 'Computer Science',
        userRole: 'admin',
        requestTime: new Date(Date.now() - 2 * 60 * 60 * 1000),
        responseTime: new Date(Date.now() - 2 * 60 * 60 * 1000 + 1500),
        latency: 1500,
        success: true
      },
      {
        userId: users[0]._id,
        sessionId: 'cs-session-002',
        conversationId: new mongoose.Types.ObjectId(),
        model: 'claude-sonnet-4',
        tokensUsed: { input: 300, output: 400, total: 700 },
        cost: { input: 0.01, output: 0.02, total: 0.03 },
        modelTier: 'premium',
        department: 'Computer Science',
        userRole: 'admin',
        requestTime: new Date(Date.now() - 1 * 60 * 60 * 1000),
        responseTime: new Date(Date.now() - 1 * 60 * 60 * 1000 + 2000),
        latency: 2000,
        success: true
      },

      // Mathematics Department
      {
        userId: users[1]._id,
        sessionId: 'math-session-001',
        conversationId: new mongoose.Types.ObjectId(),
        model: 'gpt-4o-mini',
        tokensUsed: { input: 200, output: 250, total: 450 },
        cost: { input: 0.01, output: 0.01, total: 0.02 },
        modelTier: 'cost-optimized',
        department: 'Mathematics',
        userRole: 'faculty',
        requestTime: new Date(Date.now() - 3 * 60 * 60 * 1000),
        responseTime: new Date(Date.now() - 3 * 60 * 60 * 1000 + 1800),
        latency: 1800,
        success: true
      },
      {
        userId: users[1]._id,
        sessionId: 'math-session-002',
        conversationId: new mongoose.Types.ObjectId(),
        model: 'gemini-2.5-pro',
        tokensUsed: { input: 400, output: 600, total: 1000 },
        cost: { input: 0.02, output: 0.03, total: 0.05 },
        modelTier: 'premium',
        department: 'Mathematics',
        userRole: 'faculty',
        requestTime: new Date(Date.now() - 45 * 60 * 1000),
        responseTime: new Date(Date.now() - 45 * 60 * 1000 + 3000),
        latency: 3000,
        success: true
      },

      // Physics Department
      {
        userId: users[2]._id,
        sessionId: 'physics-session-001',
        conversationId: new mongoose.Types.ObjectId(),
        model: 'gpt-5-nano',
        tokensUsed: { input: 100, output: 150, total: 250 },
        cost: { input: 0.01, output: 0.01, total: 0.02 },
        modelTier: 'cost-optimized',
        department: 'Physics',
        userRole: 'student',
        requestTime: new Date(Date.now() - 30 * 60 * 1000),
        responseTime: new Date(Date.now() - 30 * 60 * 1000 + 1200),
        latency: 1200,
        success: true
      },

      // Chemistry Department
      {
        userId: users[3]._id,
        sessionId: 'chemistry-session-001',
        conversationId: new mongoose.Types.ObjectId(),
        model: 'gpt-4o-mini',
        tokensUsed: { input: 250, output: 300, total: 550 },
        cost: { input: 0.01, output: 0.01, total: 0.02 },
        modelTier: 'cost-optimized',
        department: 'Chemistry',
        userRole: 'student',
        requestTime: new Date(Date.now() - 20 * 60 * 1000),
        responseTime: new Date(Date.now() - 20 * 60 * 1000 + 1000),
        latency: 1000,
        success: true
      },

      // Biology Department
      {
        userId: users[4]._id,
        sessionId: 'biology-session-001',
        conversationId: new mongoose.Types.ObjectId(),
        model: 'claude-haiku',
        tokensUsed: { input: 180, output: 220, total: 400 },
        cost: { input: 0.01, output: 0.01, total: 0.02 },
        modelTier: 'cost-optimized',
        department: 'Biology',
        userRole: 'faculty',
        requestTime: new Date(Date.now() - 15 * 60 * 1000),
        responseTime: new Date(Date.now() - 15 * 60 * 1000 + 900),
        latency: 900,
        success: true
      },

      // Additional Computer Science usage
      {
        userId: users[0]._id,
        sessionId: 'cs-session-003',
        conversationId: new mongoose.Types.ObjectId(),
        model: 'gpt-5-nano',
        tokensUsed: { input: 120, output: 180, total: 300 },
        cost: { input: 0.01, output: 0.01, total: 0.02 },
        modelTier: 'cost-optimized',
        department: 'Computer Science',
        userRole: 'admin',
        requestTime: new Date(Date.now() - 10 * 60 * 1000),
        responseTime: new Date(Date.now() - 10 * 60 * 1000 + 1100),
        latency: 1100,
        success: true
      }
    ];

    console.log('Creating multi-department test UniversityUsage data...');
    const results = await UniversityUsage.insertMany(testData);
    console.log(`Successfully created ${results.length} test usage records across multiple departments`);

    // Show department breakdown
    const departmentBreakdown = {};
    results.forEach(record => {
      if (!departmentBreakdown[record.department]) {
        departmentBreakdown[record.department] = {
          requests: 0,
          totalCost: 0,
          totalTokens: 0
        };
      }
      departmentBreakdown[record.department].requests++;
      departmentBreakdown[record.department].totalCost += record.cost.total;
      departmentBreakdown[record.department].totalTokens += record.tokensUsed.total;
    });

    console.log('\n=== Department Breakdown ===');
    Object.entries(departmentBreakdown).forEach(([dept, stats]) => {
      console.log(`${dept}: ${stats.requests} requests, $${stats.totalCost.toFixed(2)}, ${stats.totalTokens} tokens`);
    });

    // Close connection
    await mongoose.disconnect();
    console.log('\nDatabase connection closed');
  } catch (error) {
    console.error('Error creating test data:', error);
    process.exit(1);
  }
}

createMultiDepartmentTestData();