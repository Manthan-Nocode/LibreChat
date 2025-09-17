const { SystemRoles, Permissions, PermissionTypes } = require('librechat-data-provider');
const { updateAccessPermissions } = require('./api/models/Role');
const { logger } = require('./api/config/winston');

async function fixUserPermissions() {
  try {
    console.log('Fixing USER role permissions for tools...');

    // Update USER role to have tool permissions
    await updateAccessPermissions(SystemRoles.USER, {
      [PermissionTypes.RUN_CODE]: {
        [Permissions.USE]: true
      },
      [PermissionTypes.WEB_SEARCH]: {
        [Permissions.USE]: true
      },
      [PermissionTypes.FILE_SEARCH]: {
        [Permissions.USE]: true
      },
      [PermissionTypes.FILE_CITATIONS]: {
        [Permissions.USE]: true
      }
    });

    console.log('✅ USER role permissions updated successfully');
    console.log('Tools should now be visible in the chat interface');

  } catch (error) {
    console.error('❌ Error fixing permissions:', error.message);
    logger.error('Error fixing USER permissions:', error);
  }
}

// Run the fix
fixUserPermissions();