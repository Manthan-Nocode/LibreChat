/**
 * Simple user check script
 */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Database connection
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/LibreChat';

// Simple User Schema for checking
const userSchema = new mongoose.Schema({
  email: String,
  username: String,
  password: String,
  emailVerified: Boolean,
  role: String,
  provider: String,
  deleted: Boolean,
  createdAt: Date,
  updatedAt: Date
});

const User = mongoose.model('User', userSchema);

async function checkUser() {
  try {
    console.log('🔍 Checking user credentials and database...\n');

    // Connect to database
    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB');

    // Check if user exists
    const email = 'manthantiwari@zohomail.in';
    console.log(`📧 Looking for user: ${email}`);

    const user = await User.findOne({ email });

    if (!user) {
      console.log('❌ User not found in database');
      console.log('📝 This user needs to be registered first');
      return;
    }

    console.log('✅ User found in database');
    console.log(`🆔 User ID: ${user._id}`);
    console.log(`👤 Username: ${user.username}`);
    console.log(`🔑 Email verified: ${user.emailVerified}`);
    console.log(`🎭 Role: ${user.role}`);
    console.log(`🏢 Provider: ${user.provider}`);

    // Check password hash
    if (user.password) {
      console.log('🔒 Password hash exists');

      // Test password verification
      const testPassword = 'Man@2023than';
      const isPasswordValid = bcrypt.compareSync(testPassword, user.password);

      if (isPasswordValid) {
        console.log('✅ Password is correct');
      } else {
        console.log('❌ Password is incorrect');
        console.log('📝 Possible reasons:');
        console.log('   - Password was changed');
        console.log('   - User was created with different password');
        console.log('   - Password hash is corrupted');
      }
    } else {
      console.log('⚠️  No password hash found (social login user?)');
    }

    // Check user status
    console.log('\n📊 User Status:');
    console.log(`   Email Verified: ${user.emailVerified ? 'Yes' : 'No'}`);
    console.log(`   Account Active: ${user.deleted ? 'No' : 'Yes'}`);
    console.log(`   Created: ${user.createdAt}`);
    console.log(`   Updated: ${user.updatedAt}`);

  } catch (error) {
    console.error('❌ Error checking user:', error.message);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from database');
  }
}

// Run the check
checkUser();