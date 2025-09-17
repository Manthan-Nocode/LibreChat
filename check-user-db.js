const mongoose = require('mongoose');
require('dotenv').config();

// Define a simple User schema for this check
const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  name: { type: String },
  role: { type: String, default: 'USER' },
  isUniversityAdmin: { type: Boolean, default: false }
}, {
  timestamps: true,
  strict: false // Allow extra fields
});

const User = mongoose.model('User', userSchema);

async function checkUser() {
  try {
    // Connect to MongoDB
    const mongoURI = process.env.MONGO_URI || 'mongodb://localhost:27017/librechat';
    await mongoose.connect(mongoURI);
    console.log('Connected to MongoDB');

    // Check for the specific user
    let user = await User.findOne({ email: 'manthantiwari@zohomail.in' });

    if (user) {
      console.log('\n✅ User found:');
      console.log('   Email:', user.email);
      console.log('   Name:', user.name);
      console.log('   Role:', user.role);
      console.log('   Is University Admin:', user.isUniversityAdmin);
      console.log('   Is SUPER_ADMIN:', user.role === 'SUPER_ADMIN');
      console.log('   User ID:', user._id);
    } else {
      console.log('\n❌ User not found with email: manthantiwari@zohomail.in');

      // Try to find any SUPER_ADMIN
      const superAdmin = await User.findOne({ role: 'SUPER_ADMIN' });
      if (superAdmin) {
        console.log('\n✅ SUPER_ADMIN found:');
        console.log('   Email:', superAdmin.email);
        console.log('   Name:', superAdmin.name);
        console.log('   Role:', superAdmin.role);
        console.log('   Is University Admin:', superAdmin.isUniversityAdmin);
        console.log('   User ID:', superAdmin._id);
      } else {
        console.log('\n❌ No SUPER_ADMIN found in database');
      }

      // Try to find user with similar email pattern
      const similarUser = await User.findOne({ email: /manthan/i });
      if (similarUser) {
        console.log('\n✅ User with similar email found:');
        console.log('   Email:', similarUser.email);
        console.log('   Name:', similarUser.name);
        console.log('   Role:', similarUser.role);
        console.log('   Is University Admin:', similarUser.isUniversityAdmin);
        console.log('   User ID:', similarUser._id);
      }

      // List all users with their roles
      console.log('\n📋 All users in database:');
      const allUsers = await User.find({}, 'email name role isUniversityAdmin');
      allUsers.forEach(u => {
        console.log(`   ${u.email} - ${u.name} - ${u.role} - Admin: ${u.isUniversityAdmin}`);
      });
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.connection.close();
    console.log('\n🔌 Database connection closed');
    process.exit(0);
  }
}

checkUser();