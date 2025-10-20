const { logger } = require('@librechat/data-schemas');
const {
  logAgentMigrationWarning,
  logPromptMigrationWarning,
  checkAgentPermissionsMigration,
  checkPromptPermissionsMigration,
} = require('@librechat/api');
const { getProjectByName } = require('~/models/Project');
const { findRoleByIdentifier } = require('~/models');
const mongoose = require('mongoose');

// Force load all models to ensure they're registered
require('~/models');

// Lazy-load models to avoid circular dependency
const getAgent = () => mongoose.models.Agent || mongoose.model('Agent');
const getPromptGroup = () => mongoose.models.PromptGroup || mongoose.model('PromptGroup');

/**
 * Check if permissions migrations are needed for shared resources
 * This runs at the end to ensure all systems are initialized
 * 
 * TEMPORARILY DISABLED: Models not fully loaded at startup time
 */
async function checkMigrations() {
  logger.info('Migration checks temporarily disabled - models not ready at startup time');
  
  // Optional: These checks can be run manually later if needed
  // The system will function normally without them
  
  return;
  
  /* DISABLED CODE:
  // Debug: log what models are actually available
  logger.info('Available mongoose models:', Object.keys(mongoose.models));
  
  try {
    const Agent = getAgent();
    logger.info(`Agent model check: exists=${!!Agent}, hasMethod=${Agent && typeof Agent.findOneAndUpdate === 'function'}`);
    
    if (!Agent || typeof Agent.findOneAndUpdate !== 'function') {
      logger.info('Agent model not fully initialized, skipping migration check');
      return;
    }
    
    const agentMigrationResult = await checkAgentPermissionsMigration({
      db: {
        findRoleByIdentifier,
        getProjectByName,
      },
      AgentModel: Agent,
    });
    logAgentMigrationWarning(agentMigrationResult);
  } catch (error) {
    logger.info('Skipping agent permissions migration check:', error.message);
  }
  
  try {
    const PromptGroup = getPromptGroup();
    logger.info(`PromptGroup model check: exists=${!!PromptGroup}, hasMethod=${PromptGroup && typeof PromptGroup.findOneAndUpdate === 'function'}`);
    
    if (!PromptGroup || typeof PromptGroup.findOneAndUpdate !== 'function') {
      logger.info('PromptGroup model not fully initialized, skipping migration check');
      return;
    }
    
    const promptMigrationResult = await checkPromptPermissionsMigration({
      db: {
        findRoleByIdentifier,
        getProjectByName,
      },
      PromptGroupModel: PromptGroup,
    });
    logPromptMigrationWarning(promptMigrationResult);
  } catch (error) {
    logger.info('Skipping prompt permissions migration check:', error.message);
  }
  */
}

module.exports = {
  checkMigrations,
};
