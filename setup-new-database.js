/**
 * Database Replication Script
 * Creates a fresh database with structure + sample data
 */

require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Import models
const User = require('./api/models/User');
const Company = require('./api/models/company/Company');
const CompanyBudget = require('./api/models/company/CompanyBudget');
const CompanyQuota = require('./api/models/company/CompanyQuota');
const CompanyUsage = require('./api/models/company/CompanyUsage');
const CompanyAudit = require('./api/models/company/CompanyAudit');

async function setupNewDatabase() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/LibreChat', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to MongoDB\n');

    // STEP 1: Clear existing data (CAREFUL!)
    console.log('🗑️  Clearing existing data...');
    const confirm = process.argv.includes('--confirm');
    if (!confirm) {
      console.log('⚠️  WARNING: This will DELETE ALL DATA!');
      console.log('Run with --confirm flag if you are sure:');
      console.log('node setup-new-database.js --confirm\n');
      process.exit(0);
    }

    await User.deleteMany({});
    await Company.deleteMany({});
    await CompanyBudget.deleteMany({});
    await CompanyQuota.deleteMany({});
    await CompanyUsage.deleteMany({});
    await CompanyAudit.deleteMany({});
    console.log('✅ Cleared all collections\n');

    // STEP 2: Create default company
    console.log('🏢 Creating default company...');
    const company = await Company.create({
      name: 'Default Company',
      domain: 'default.com',
      isActive: true,
      settings: {
        allowRegistration: true,
        requireEmailVerification: false,
      },
      createdAt: new Date(),
    });
    console.log(`✅ Created company: ${company.name} (ID: ${company._id})\n`);

    // STEP 3: Create admin user
    console.log('👤 Creating admin user...');
    const hashedPassword = await bcrypt.hash('admin123', 10);
    const adminUser = await User.create({
      provider: 'local',
      email: 'admin@default.com',
      password: hashedPassword,
      username: 'admin',
      name: 'System Administrator',
      avatar: null,
      role: 'ADMIN',
      companyId: company._id,
      isEnabled: true,
      emailVerified: true,
      createdAt: new Date(),
    });
    console.log(`✅ Created admin: ${adminUser.email}\n`);

    // STEP 4: Create sample regular user
    console.log('👥 Creating sample user...');
    const userPassword = await bcrypt.hash('user123', 10);
    const regularUser = await User.create({
      provider: 'local',
      email: 'user@default.com',
      password: userPassword,
      username: 'user1',
      name: 'John Doe',
      avatar: null,
      role: 'USER',
      companyId: company._id,
      businessUnit: 'Engineering',
      isEnabled: true,
      emailVerified: true,
      createdAt: new Date(),
    });
    console.log(`✅ Created user: ${regularUser.email}\n`);

    // STEP 5: Create company budget
    console.log('💰 Creating company budget...');
    const budget = await CompanyBudget.create({
      companyId: company._id,
      monthlyBudget: 10000, // $10,000 per month
      currency: 'USD',
      period: 'monthly',
      notificationThreshold: 80, // Alert at 80%
      isActive: true,
      createdAt: new Date(),
    });
    console.log(`✅ Created budget: $${budget.monthlyBudget}/month\n`);

    // STEP 6: Create user quotas
    console.log('📊 Creating user quotas...');
    const adminQuota = await CompanyQuota.create({
      companyId: company._id,
      userId: adminUser._id,
      model: 'gpt-4',
      dailyLimit: 100000, // 100k tokens/day
      monthlyLimit: 3000000, // 3M tokens/month
      tokensUsedToday: 0,
      tokensUsedThisMonth: 0,
      lastResetDate: new Date(),
      isActive: true,
    });

    const userQuota = await CompanyQuota.create({
      companyId: company._id,
      userId: regularUser._id,
      model: 'gpt-4',
      dailyLimit: 50000, // 50k tokens/day
      monthlyLimit: 1500000, // 1.5M tokens/month
      tokensUsedToday: 0,
      tokensUsedThisMonth: 0,
      lastResetDate: new Date(),
      isActive: true,
    });
    console.log(`✅ Created quotas for ${2} users\n`);

    // STEP 7: Create sample usage record
    console.log('📈 Creating sample usage...');
    const usage = await CompanyUsage.create({
      companyId: company._id,
      userId: regularUser._id,
      conversationId: 'sample-conversation-1',
      model: 'gpt-4',
      endpoint: 'openAI',
      promptTokens: 100,
      completionTokens: 150,
      totalTokens: 250,
      estimatedCost: 0.0125, // $0.0125
      businessUnit: 'Engineering',
      createdAt: new Date(),
    });
    console.log(`✅ Created sample usage record\n`);

    // STEP 8: Create audit log
    console.log('📝 Creating sample audit log...');
    const audit = await CompanyAudit.create({
      companyId: company._id,
      userId: adminUser._id,
      eventType: 'auth.login',
      category: 'authentication',
      description: 'Admin user logged in',
      ipAddress: '127.0.0.1',
      userAgent: 'Setup Script',
      metadata: {
        email: adminUser.email,
        loginMethod: 'local',
      },
      timestamp: new Date(),
    });
    console.log(`✅ Created audit log\n`);

    // STEP 9: Summary
    console.log('═══════════════════════════════════════════════');
    console.log('🎉 DATABASE SETUP COMPLETE!');
    console.log('═══════════════════════════════════════════════\n');
    console.log('📋 CREDENTIALS:');
    console.log('-------------------------------------------');
    console.log('Admin Login:');
    console.log(`  Email:    admin@default.com`);
    console.log(`  Password: admin123`);
    console.log('');
    console.log('Regular User:');
    console.log(`  Email:    user@default.com`);
    console.log(`  Password: user123`);
    console.log('-------------------------------------------\n');
    console.log('📊 DATABASE SUMMARY:');
    console.log(`  Company:    ${company.name}`);
    console.log(`  Users:      2 (1 admin, 1 user)`);
    console.log(`  Budget:     $${budget.monthlyBudget}/month`);
    console.log(`  Quotas:     2 created`);
    console.log(`  Usage:      1 sample record`);
    console.log(`  Audits:     1 sample log`);
    console.log('-------------------------------------------\n');
    console.log('🚀 Next Steps:');
    console.log('1. Start backend: npm run backend:dev');
    console.log('2. Start frontend: npm run frontend:dev');
    console.log('3. Login at http://localhost:3080');
    console.log('═══════════════════════════════════════════════\n');

  } catch (error) {
    console.error('❌ Error setting up database:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Disconnected from MongoDB');
    process.exit(0);
  }
}

// Run setup
setupNewDatabase();
