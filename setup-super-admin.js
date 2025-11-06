require('dotenv').config();
const mongoose = require('mongoose');

async function setupSuperAdmin() {
  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/LibreChat';
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB\n');

    // Direct query without model imports
    const User = mongoose.connection.collection('users');
    
    // Check for existing super admins
    const superAdmins = await User.find({ isSuperAdmin: true }).toArray();
    console.log('🔍 Super Admins found:', superAdmins.length);
    
    if (superAdmins.length > 0) {
      console.log('\nExisting Super Admins:');
      superAdmins.forEach(u => {
        console.log(`   ✅ ${u.email} (${u.name || 'No name'})`);
      });
      console.log('\n✨ Super admin already exists!');
      console.log('\n🚀 Run test with:');
      console.log(`   node test-super-admin-api.js ${superAdmins[0].email} your-password`);
    } else {
      console.log('\n⚠️  No super admin found! Creating one...');
      
      // Find first user
      const firstUser = await User.findOne({});
      
      if (firstUser) {
        await User.updateOne(
          { _id: firstUser._id },
          { $set: { isSuperAdmin: true } }
        );
        console.log(`✅ Made ${firstUser.email} a super admin!`);
        console.log('\n📝 Login Credentials:');
        console.log(`   Email: ${firstUser.email}`);
        console.log(`   Password: <your existing password>`);
        console.log('\n🚀 Run test with:');
        console.log(`   node test-super-admin-api.js ${firstUser.email} your-password`);
      } else {
        console.log('❌ No users found in database. Please register a user first.');
        await mongoose.disconnect();
        process.exit(1);
      }
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

setupSuperAdmin();
