const mongoose = require('mongoose');
const { User } = require('./api/db/models');
require('dotenv').config();

async function setUserAsUniversityAdmin() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/LibreChat');
    console.log('✅ Connected to MongoDB');

    // Update the specified user to be a university admin
    const email = process.argv[2] || 'manthantiwari@zohomail.in';
    
    const updatedUser = await User.findOneAndUpdate(
      { email: email },
      {
        $set: {
          isUniversityAdmin: true,
          'university.department': 'Administration',
          'university.position': 'System Administrator',
          'university.status': 'active',
          'university.joinDate': new Date()
        }
      },
      { new: true }
    );

    if (updatedUser) {
      console.log('✅ User updated successfully:');
      console.log(`📧 Email: ${updatedUser.email}`);
      console.log(`👤 Name: ${updatedUser.name}`);
      console.log(`🏷️ Role: ${updatedUser.role}`);
      console.log(`🎓 isUniversityAdmin: ${updatedUser.isUniversityAdmin}`);
      console.log(`🏫 University: ${JSON.stringify(updatedUser.university, null, 2)}`);
    } else {
      console.log('❌ User not found');
    }

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Database connection closed');
  }
}

setUserAsUniversityAdmin();
