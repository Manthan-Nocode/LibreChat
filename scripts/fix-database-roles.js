require('dotenv').config();
const mongoose = require('mongoose');
const RoleManagementService = require('../api/services/RoleManagementService');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

async function fixDatabaseRoles() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('   LibreChat Database Role Standardization Tool v2.0        ');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');
  console.log('This tool will:');
  console.log('1. Analyze current role distribution');
  console.log('2. Standardize all role values to uppercase');
  console.log('3. Sync role flags with their definitions');
  console.log('4. Ensure at least one SUPER_ADMIN exists');
  console.log('5. Clear all sessions (users will need to re-login)');
  console.log('6. Create audit logs for all changes');
  console.log('');
  console.log('⚠️  WARNING: This will log out all users!');
  console.log('');

  const answer = await new Promise(resolve => {
    rl.question('Do you want to proceed? (yes/no): ', resolve);
  });

  if (answer.toLowerCase() !== 'yes') {
    console.log('Operation cancelled.');
    process.exit(0);
  }

  try {
    // Connect to database
    console.log('\n🔌 Connecting to database...');
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/librechat', {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('✅ Connected to database\n');

    // Initialize Role Management Service
    await RoleManagementService.initializeCollections();

    // Show current state before cleanup
    console.log('📊 Current Role Distribution:');
    const beforeDistribution = await RoleManagementService.analyzeRoleDistribution();
    console.table(beforeDistribution.distribution);

    // Perform cleanup
    const results = await RoleManagementService.performDatabaseCleanup({
      createBackup: true,
      dryRun: false
    });

    console.log('\n═══════════════════════════════════════════════════════════');
    console.log('                    CLEANUP COMPLETED                       ');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Total Users Processed: ${results.stats.totalUsers}`);
    console.log(`Roles Standardized: ${results.stats.rolesStandardized}`);
    console.log(`Flags Synced: ${results.stats.flagsSynced}`);
    console.log(`Sessions Cleared: ${results.stats.sessionsCleared}`);
    console.log(`Duration: ${Math.round(results.duration / 1000)}s`);
    console.log('═══════════════════════════════════════════════════════════');

    // Show final distribution
    console.log('\n📊 Final Role Distribution:');
    const finalDistribution = await RoleManagementService.analyzeRoleDistribution();
    console.table(finalDistribution.distribution);

    // Find and display super admins
    const User = mongoose.model('User');
    const superAdmins = await User.find({ role: 'SUPER_ADMIN' })
      .select('email username')
      .lean();

    console.log('\n👑 Super Administrators:');
    if (superAdmins.length > 0) {
      superAdmins.forEach(admin => {
        console.log(`   - ${admin.email} (${admin.username || 'N/A'})`);
      });
    } else {
      console.log('   No super admins found!');
    }

    // Show admin users
    const admins = await User.find({ role: 'ADMIN' })
      .select('email username')
      .lean();

    console.log('\n🔑 Administrators:');
    if (admins.length > 0) {
      admins.forEach(admin => {
        console.log(`   - ${admin.email} (${admin.username || 'N/A'})`);
      });
    } else {
      console.log('   No admins found');
    }

    console.log('\n✅ All done! Users will need to log in again with their credentials.');
    console.log('\n🔒 Next Steps:');
    console.log('1. Restart your backend server');
    console.log('2. Clear browser cache and cookies');
    console.log('3. Log in with your credentials');
    console.log('4. Test admin panel access');

  } catch (error) {
    console.error('\n❌ Error during cleanup:', error);
    process.exit(1);
  } finally {
    rl.close();
    await mongoose.disconnect();
    process.exit(0);
  }
}

// Run the script
fixDatabaseRoles();