const path = require('path');
require('module-alias')({ base: path.resolve(__dirname, '.') });
const { connectDb } = require('./api/db');
const UniversityUsage = require('./api/models/university/UniversityUsage');
const UniversityBudget = require('./api/models/university/UniversityBudget');
const { logger } = require('@librechat/data-schemas');

async function checkBudgetAndCompliance() {
  try {
    await connectDb();
    logger.info('Connected to MongoDB');

    // Check recent usage records
    const usageRecords = await UniversityUsage.find({})
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('userId', 'username email')
      .populate('departmentId', 'name');

    logger.info(`Found ${usageRecords.length} usage records:`);
    usageRecords.forEach((record, index) => {
      logger.info(`${index + 1}. User: ${record.userId?.email || 'Unknown'}, Model: ${record.modelName}, Cost: $${record.cost}, Date: ${record.createdAt}`);
    });

    // Check budget data
    const budgetData = await UniversityBudget.find({})
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('departmentId', 'name');

    logger.info(`\nFound ${budgetData.length} budget records:`);
    budgetData.forEach((budget, index) => {
      logger.info(`${index + 1}. Dept: ${budget.departmentId?.name || 'Unknown'}, Allocated: $${budget.totalAllocated}, Used: $${budget.totalUsed}, Remaining: $${budget.remainingBudget}`);
    });

    // Check user who made the GPT-5 query
    const User = require('./api/models/User');
    const userRecord = await User.findOne({ email: 'manthantiwari@zohomail.in' });
    if (userRecord) {
      logger.info(`\nUser found: ${userRecord.email}, ID: ${userRecord._id}, Department: ${userRecord.departmentId || 'None'}`);
      
      // Check usage for this specific user
      const userUsage = await UniversityUsage.find({ userId: userRecord._id })
        .sort({ createdAt: -1 })
        .limit(5);
      
      logger.info(`User has ${userUsage.length} usage records:`);
      userUsage.forEach((usage, index) => {
        logger.info(`  ${index + 1}. Model: ${usage.modelName}, Cost: $${usage.cost}, Date: ${usage.createdAt}`);
      });
    } else {
      logger.info('User not found in database');
    }

    process.exit(0);
  } catch (error) {
    logger.error('Error checking database:', error);
    process.exit(1);
  }
}

checkBudgetAndCompliance();