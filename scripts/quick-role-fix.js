require('dotenv').config();
const mongoose = require('mongoose');
const RoleManagementService = require('../api/services/RoleManagementService');

async function quickRoleFix() {
  console.log('🔧 Quick Role Fix for LibreChat');
  console.log('═════════════════════════════════\n');

  try {
    // Connect to database
    console.log('🔌 Connecting to database...');
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/librechat');
    console.log('✅ Connected to database\n');

    // Initialize Role Management Service
    await RoleManagementService.initializeCollections();

    // Show current state
    console.log('📊 Current Role Distribution:');
    const distribution = await RoleManagementService.analyzeRoleDistribution();
    console.table(distribution.distribution);

    // Get User model
    const User = mongoose.model('User');

    // Fix 1: Ensure manthantiwari@zohomail.in is SUPER_ADMIN
    console.log('\n🔑 Ensuring SUPER_ADMIN exists...');
    const superAdminUser = await User.findOneAndUpdate(
      { email: 'manthantiwari@zohomail.in' },
      { 
        $set: { 
          role: 'SUPER_ADMIN',
          'flags.isUniversityAdmin': true,
          'flags.isSystemAdmin': true,
          'flags.canManageRoles': true,
          'flags.canAccessAllData': true,
          'flags.isEmailVerified': true,
          'flags.isActive': true
        }
      },
      { new: true }
    );

    if (superAdminUser) {
      console.log(`✅ Updated ${superAdminUser.email} as SUPER_ADMIN`);
    } else {
      console.log('❌ User manthantiwari@zohomail.in not found');
    }

    // Fix 2: Standardize all roles to uppercase
    console.log('\n📝 Standardizing roles...');
    const roleMapping = {
      'admin': 'ADMIN',
      'Admin': 'ADMIN',
      'administrator': 'ADMIN',
      'Administrator': 'ADMIN',
      'super_admin': 'SUPER_ADMIN',
      'superadmin': 'SUPER_ADMIN',
      'SuperAdmin': 'SUPER_ADMIN',
      'Super_Admin': 'SUPER_ADMIN',
      'user': 'USER',
      'User': 'USER',
      'member': 'USER',
      'student': 'USER'
    };

    let totalFixed = 0;
    for (const [oldRole, newRole] of Object.entries(roleMapping)) {
      const result = await User.updateMany(
        { role: oldRole },
        { 
          $set: { 
            role: newRole,
            'metadata.updatedAt': new Date()
          }
        }
      );

      if (result.modifiedCount > 0) {
        console.log(`✅ Fixed ${result.modifiedCount} users from '${oldRole}' to '${newRole}'`);
        totalFixed += result.modifiedCount;
      }
    }

    // Fix 3: Sync flags for all users
    console.log('\n🔗 Syncing role flags...');
    const roleConfig = RoleManagementService.ROLES;
    
    for (const [roleName, config] of Object.entries(roleConfig)) {
      const result = await User.updateMany(
        { role: roleName },
        { 
          $set: {
            'flags.isUniversityAdmin': config.flags.isUniversityAdmin,
            'flags.isSystemAdmin': config.flags.isSystemAdmin,
            'flags.canManageRoles': config.flags.canManageRoles,
            'flags.canAccessAllData': config.flags.canAccessAllData,
            'metadata.updatedAt': new Date()
          }
        }
      );

      if (result.modifiedCount > 0) {
        console.log(`✅ Synced flags for ${result.modifiedCount} ${roleName} users`);
      }
    }

    // Fix 4: Clear sessions
    console.log('\n🧹 Clearing sessions...');
    try {
      const db = mongoose.connection.db;
      const sessionsResult = await db.collection('sessions').deleteMany({});
      console.log(`✅ Cleared ${sessionsResult.deletedCount} sessions`);
      
      const tokensResult = await db.collection('refresh_tokens').deleteMany({});
      console.log(`✅ Cleared ${tokensResult.deletedCount} refresh tokens`);
    } catch (error) {
      console.log('ℹ️  Session collections not found or already empty');
    }

    // Show final state
    console.log('\n📊 Final Role Distribution:');
    const finalDistribution = await RoleManagementService.analyzeRoleDistribution();
    console.table(finalDistribution.distribution);

    // Show super admins
    const superAdmins = await User.find({ role: 'SUPER_ADMIN' })
      .select('email username role flags')
      .lean();

    console.log('\n👑 Super Administrators:');
    superAdmins.forEach(admin => {
      console.log(`   - ${admin.email}`);
      console.log(`     Role: ${admin.role}`);
      console.log(`     Flags:`, admin.flags);
    });

    console.log('\n✅ Role fix completed!');
    console.log('\n🔒 Next Steps:');
    console.log('1. Restart your backend server');
    console.log('2. Clear browser cache and cookies');
    console.log('3. Log in with your credentials');
    console.log('4. Test admin panel access');

  } catch (error) {
    console.error('\n❌ Error during role fix:', error);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

// Run the script
quickRoleFix();