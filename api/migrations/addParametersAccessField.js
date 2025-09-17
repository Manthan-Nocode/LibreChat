/**
 * Migration: Add parametersAccess field to User model
 * This adds a parametersAccess boolean field to all users
 * - Admins will have access by default through role check
 * - Regular users will have parametersAccess: false by default
 */

const { User } = require('../db/models');
const { SystemRoles } = require('librechat-data-provider');
const { logger } = require('@librechat/data-schemas');

const addParametersAccessField = async () => {
  try {
    logger.info('Starting migration: Adding parametersAccess field to User model');
    
    // Add parametersAccess field to all users who don't have it
    const result = await User.updateMany(
      { parametersAccess: { $exists: false } },
      { $set: { parametersAccess: false } }
    );

    logger.info(`Migration completed: Added parametersAccess field to ${result.modifiedCount} users`);
    
    // Log current counts
    const totalUsers = await User.countDocuments();
    const admins = await User.countDocuments({ 
      role: { $in: [SystemRoles.ADMIN, SystemRoles.SUPER_ADMIN] } 
    });
    const withAccess = await User.countDocuments({ parametersAccess: true });
    
    logger.info('Parameters access summary:', {
      totalUsers,
      admins: `${admins} (always have access)`,
      explicitAccess: withAccess,
      noAccess: totalUsers - admins - withAccess
    });

    return {
      success: true,
      usersUpdated: result.modifiedCount,
      totalUsers,
      admins,
      withAccess
    };
  } catch (error) {
    logger.error('Migration failed: Adding parametersAccess field', error);
    throw error;
  }
};

// Run migration if called directly
if (require.main === module) {
  const path = require('path');
  require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
  require('module-alias')({ base: path.resolve(__dirname, '..') });
  
  const { connectDb } = require('../db');
  
  (async () => {
    try {
      await connectDb();
      const result = await addParametersAccessField();
      logger.info('Migration result:', result);
      process.exit(0);
    } catch (error) {
      logger.error('Migration failed:', error);
      process.exit(1);
    }
  })();
}

module.exports = { addParametersAccessField };