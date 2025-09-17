const mongoose = require('mongoose');
const { User } = require('./api/db/models');
require('dotenv').config();

async function setUniversityAdmin() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/LibreChat');

    // Update Elena to be a university admin instead of SUPER_ADMIN
    const updatedUser = await User.findOneAndUpdate(
      { email: 'elena.rodriguez@extensionlabs.edu' },
      {
        role: 'USER',
        isUniversityAdmin: true,
        university: {
          department: 'Computer Science',
          position: 'Department Head',
          status: 'active',
          joinDate: new Date()
        }
      },
      { new: true }
    );

    if (updatedUser) {
      console.log('User updated successfully:');
      console.log(`Email: ${updatedUser.email}`);
      console.log(`Name: ${updatedUser.name}`);
      console.log(`Role: ${updatedUser.role}`);
      console.log(`isUniversityAdmin: ${updatedUser.isUniversityAdmin}`);
      console.log(`University: ${JSON.stringify(updatedUser.university)}`);
    } else {
      console.log('User not found');
    }

    await mongoose.disconnect();
    console.log('\nDatabase connection closed');

  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

setUniversityAdmin();