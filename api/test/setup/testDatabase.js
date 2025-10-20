/**
 * Test Database Setup Utilities
 * Provides MongoDB Memory Server and test fixtures for integration tests
 */

const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ObjectId } = require('mongodb');

let mongoServer;

/**
 * Connect to in-memory MongoDB for testing
 * @returns {Promise<MongoMemoryServer>} MongoDB Memory Server instance
 */
async function connectTestDb() {
  // Create in-memory MongoDB server
  mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();

  // Connect mongoose
  await mongoose.connect(mongoUri, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  });

  console.log('✅ Connected to test database:', mongoUri);
  return mongoServer;
}

/**
 * Disconnect and stop MongoDB Memory Server
 */
async function disconnectTestDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongoServer) {
    await mongoServer.stop();
  }
  console.log('✅ Disconnected from test database');
}

/**
 * Clear all collections in test database
 */
async function clearTestDb() {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
  console.log('✅ Cleared test database');
}

/**
 * Create test user fixtures
 * @param {Object} User - User model
 * @returns {Promise<Object>} Test users
 */
async function createTestUsers(User) {
  const users = {
    admin: await User.create({
      _id: new ObjectId(),
      name: 'Admin User',
      email: 'admin@test.com',
      username: 'admin',
      role: 'ADMIN',
      companyId: 'test-company-id',
      businessUnit: 'Engineering',
      password: 'hashedpassword123',
      isActive: true,
    }),
    user: await User.create({
      _id: new ObjectId(),
      name: 'Regular User',
      email: 'user@test.com',
      username: 'user',
      role: 'USER',
      companyId: 'test-company-id',
      businessUnit: 'Marketing',
      password: 'hashedpassword123',
      isActive: true,
    }),
    superAdmin: await User.create({
      _id: new ObjectId(),
      name: 'Super Admin',
      email: 'superadmin@test.com',
      username: 'superadmin',
      role: 'SUPER_ADMIN',
      companyId: 'test-company-id',
      businessUnit: 'Engineering',
      password: 'hashedpassword123',
      isActive: true,
    }),
  };

  console.log('✅ Created test users');
  return users;
}

/**
 * Create test company usage fixtures
 * @param {Object} CompanyUsage - CompanyUsage model
 * @param {Object} users - Test users
 * @returns {Promise<Array>} Created usage records
 */
async function createTestUsage(CompanyUsage, users) {
  const now = new Date();
  const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000);
  const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);

  const usageRecords = await CompanyUsage.create([
    // Recent usage for admin user
    {
      companyId: 'test-company-id',
      userId: users.admin._id,
      businessUnit: 'Engineering',
      modelName: 'gpt-4',
      model: 'gpt-4',
      sessionId: 'test-session-1',
      modelTier: 'premium',
      userRole: 'admin',
      requestTime: now,
      tokensUsed: { input: 600, output: 400, total: 1000 },
      cost: { input: 0.018, output: 0.012, total: 0.03 },
      latency: 1200,
      success: true,
    },
    {
      companyId: 'test-company-id',
      userId: users.admin._id,
      businessUnit: 'Engineering',
      modelName: 'gpt-3.5-turbo',
      model: 'gpt-3.5-turbo',
      sessionId: 'test-session-2',
      modelTier: 'cost-optimized',
      userRole: 'admin',
      requestTime: oneDayAgo,
      tokensUsed: { input: 300, output: 200, total: 500 },
      cost: { input: 0.0006, output: 0.0004, total: 0.001 },
      latency: 800,
      success: true,
    },
    // Usage for regular user
    {
      companyId: 'test-company-id',
      userId: users.user._id,
      businessUnit: 'Marketing',
      modelName: 'gpt-4',
      model: 'gpt-4',
      sessionId: 'test-session-3',
      modelTier: 'premium',
      userRole: 'employee',
      requestTime: oneDayAgo,
      tokensUsed: { input: 1200, output: 800, total: 2000 },
      cost: { input: 0.036, output: 0.024, total: 0.06 },
      latency: 1500,
      success: true,
    },
    // Older usage
    {
      companyId: 'test-company-id',
      userId: users.user._id,
      businessUnit: 'Marketing',
      modelName: 'gpt-3.5-turbo',
      model: 'gpt-3.5-turbo',
      sessionId: 'test-session-4',
      modelTier: 'cost-optimized',
      userRole: 'employee',
      requestTime: sevenDaysAgo,
      tokensUsed: { input: 500, output: 300, total: 800 },
      cost: { input: 0.001, output: 0.0006, total: 0.0016 },
      latency: 900,
      success: true,
    },
    // Failed request
    {
      companyId: 'test-company-id',
      userId: users.admin._id,
      businessUnit: 'Engineering',
      modelName: 'gpt-4',
      model: 'gpt-4',
      sessionId: 'test-session-5',
      modelTier: 'premium',
      userRole: 'admin',
      requestTime: now,
      tokensUsed: { input: 0, output: 0, total: 0 },
      cost: { input: 0, output: 0, total: 0 },
      latency: 5000,
      success: false,
      errorMessage: 'API timeout',
    },
  ]);

  console.log('✅ Created test usage records');
  return usageRecords;
}

/**
 * Create test quota fixtures
 * @param {Object} CompanyQuota - CompanyQuota model
 * @param {Object} users - Test users
 * @returns {Promise<Array>} Created quota records
 */
async function createTestQuotas(CompanyQuota, users) {
  const now = new Date();
  const currentMonth = now.getMonth() + 1; // 1-12
  const currentYear = now.getFullYear();
  const periodStart = new Date(currentYear, now.getMonth(), 1);
  const periodEnd = new Date(currentYear, now.getMonth() + 1, 0);

  const quotas = await CompanyQuota.create([
    {
      userId: users.admin._id,
      companyId: 'test-company-id',
      userRole: 'admin',
      tokenLimit: 100000,
      tokenUsed: 1500,
      costLimit: 10.0,
      costUsed: 0.031,
      resetDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      currentPeriod: {
        month: currentMonth,
        year: currentYear,
        startDate: periodStart,
        endDate: periodEnd,
      },
    },
    {
      userId: users.user._id,
      companyId: 'test-company-id',
      userRole: 'employee',
      tokenLimit: 50000,
      tokenUsed: 2800,
      costLimit: 5.0,
      costUsed: 0.0616,
      resetDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      currentPeriod: {
        month: currentMonth,
        year: currentYear,
        startDate: periodStart,
        endDate: periodEnd,
      },
    },
  ]);

  console.log('✅ Created test quota records');
  return quotas;
}

/**
 * Create test budget fixtures
 * @param {Object} CompanyBudget - CompanyBudget model
 * @returns {Promise<Array>} Created budget records
 */
async function createTestBudgets(CompanyBudget) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const budgets = await CompanyBudget.create([
    {
      companyId: 'test-company-id',
      businessUnit: 'Engineering',
      budgetPeriod: 'monthly',
      period: {
        start: new Date(currentYear, now.getMonth(), 1),
        end: new Date(currentYear, now.getMonth() + 1, 0),
        month: currentMonth,
        year: currentYear,
      },
      allocations: {
        total: 1000.0,
        premium: 600.0,
        costOptimized: 400.0,
      },
      spent: {
        total: 150.5,
        premium: 100.0,
        costOptimized: 50.5,
      },
      remaining: {
        total: 849.5,
        premium: 500.0,
        costOptimized: 349.5,
      },
      status: 'active',
      createdBy: new ObjectId(),
    },
    {
      companyId: 'test-company-id',
      businessUnit: 'Marketing',
      budgetPeriod: 'monthly',
      period: {
        start: new Date(currentYear, now.getMonth(), 1),
        end: new Date(currentYear, now.getMonth() + 1, 0),
        month: currentMonth,
        year: currentYear,
      },
      allocations: {
        total: 500.0,
        premium: 300.0,
        costOptimized: 200.0,
      },
      spent: {
        total: 75.25,
        premium: 50.0,
        costOptimized: 25.25,
      },
      remaining: {
        total: 424.75,
        premium: 250.0,
        costOptimized: 174.75,
      },
      status: 'active',
      createdBy: new ObjectId(),
    },
  ]);

  console.log('✅ Created test budget records');
  return budgets;
}

/**
 * Generate JWT token for testing
 * @param {Object} user - User object
 * @returns {string} JWT token
 */
function generateTestToken(user) {
  const jwt = require('jsonwebtoken');
  return jwt.sign(
    {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    },
    process.env.JWT_SECRET || 'test-secret',
    { expiresIn: '1h' }
  );
}

module.exports = {
  connectTestDb,
  disconnectTestDb,
  clearTestDb,
  createTestUsers,
  createTestUsage,
  createTestQuotas,
  createTestBudgets,
  generateTestToken,
};
