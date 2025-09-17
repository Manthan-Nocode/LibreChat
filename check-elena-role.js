const mongoose = require('mongoose');
const { User } = require('./api/db/models');
require('dotenv').config();

async function checkElenaRole() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/LibreChat');

    // Find Elena's user
    const user = await User.findOne({ email: 'elena.rodriguez@extensionlabs.edu' });

    if (user) {
      console.log('Elena Rodriguez user found:');
      console.log(`ID: ${user._id}`);
      console.log(`Email: ${user.email}`);
      console.log(`Name: ${user.name}`);
      console.log(`Role: ${user.role}`);
      console.log(`isUniversityAdmin: ${user.isUniversityAdmin || false}`);

      // Check if role is in the document
      const userObj = user.toObject();
      console.log('\nFull user object:');
      console.log(JSON.stringify(userObj, null, 2));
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

checkElenaRole();