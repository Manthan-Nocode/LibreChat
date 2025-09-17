const { SystemRoles, Permissions, PermissionTypes } = require('librechat-data-provider');
const Role = require('./db/models').Role;
const logger = require('./config/winston');

async function fixUserPermissions() {
  try {
    console.log('Finding USER role...');

    // Find the USER role
    const userRole = await Role.findOne({ name: SystemRoles.USER });
    if (!userRole) {
      console.log('USER role not found, creating it...');
      // It will be created with defaults when accessed
      return;
    }

    console.log('Current USER role permissions:', JSON.stringify(userRole.permissions, null, 2));

    // Update permissions for tools
    const permissions = userRole.permissions || {};

    permissions[PermissionTypes.RUN_CODE] = permissions[PermissionTypes.RUN_CODE] || {};
    permissions[PermissionTypes.RUN_CODE][Permissions.USE] = true;

    permissions[PermissionTypes.WEB_SEARCH] = permissions[PermissionTypes.WEB_SEARCH] || {};
    permissions[PermissionTypes.WEB_SEARCH][Permissions.USE] = true;

    permissions[PermissionTypes.FILE_SEARCH] = permissions[PermissionTypes.FILE_SEARCH] || {};
    permissions[PermissionTypes.FILE_SEARCH][Permissions.USE] = true;

    permissions[PermissionTypes.FILE_CITATIONS] = permissions[PermissionTypes.FILE_CITATIONS] || {};
    permissions[PermissionTypes.FILE_CITATIONS][Permissions.USE] = true;

    // Save the updated role
    userRole.permissions = permissions;
    await userRole.save();

    console.log('✅ USER role permissions updated successfully');
    console.log('Updated permissions:', JSON.stringify(permissions, null, 2));
    console.log('Tools should now be visible in the chat interface');

    process.exit(0);

  } catch (error) {
    console.error('❌ Error fixing permissions:', error.message);
    logger.error('Error fixing USER permissions:', error);
    process.exit(1);
  }
}

// Run the fix
fixUserPermissions();