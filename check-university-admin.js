const mongoose = require('mongoose');
const { User } = require('./api/db/models');
require('dotenv').config();

async function checkAndUpdateUniversityAdmin() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/librechat');

    // Find the test user
    const userEmail = 'elena.rodriguez@extensionlabs.edu';
    const user = await User.findOne({ email: userEmail });

    console.log('User found:', {
      id: user._id,
      email: user.email,
      role: user.role,
      isUniversityAdmin: user.isUniversityAdmin || false
    });

    // Update user to have university admin flag
    if (!user.isUniversityAdmin) {
      console.log('\nUpdating user to have university admin privileges...');

      const updatedUser = await User.findByIdAndUpdate(
        user._id,
        {
          isUniversityAdmin: true,
          // Ensure user has proper university structure
          university: {
            department: 'Computer Science',
            position: 'Department Head',
            status: 'active',
            joinDate: new Date()
          }
        },
        { new: true }
      );

      console.log('User updated:', {
        id: updatedUser._id,
        email: updatedUser.email,
        role: updatedUser.role,
        isUniversityAdmin: updatedUser.isUniversityAdmin,
        university: updatedUser.university
      });
    } else {
      console.log('\nUser already has university admin privileges');
    }

    // Test with a different user as regular user for comparison
    const regularUser = await User.findOne({ email: 'user@example.com' });
    if (regularUser) {
      console.log('\nRegular user for comparison:', {
        id: regularUser._id,
        email: regularUser.email,
        role: regularUser.role,
        isUniversityAdmin: regularUser.isUniversityAdmin || false
      });
    }

    await mongoose.disconnect();
    console.log('\nDatabase connection closed');

  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

checkAndUpdateUniversityAdmin();