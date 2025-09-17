const mongoose = require('mongoose');
const { User } = require('./api/db/models');
require('dotenv').config();

async function listUsers() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/LibreChat');

    console.log('Connected to database. Listing users...\n');

    // List all users with their roles
    const users = await User.find({}, 'email name role isUniversityAdmin university createdAt');

    console.log(`Found ${users.length} users:\n`);

    users.forEach((user, index) => {
      console.log(`${index + 1}. ${user.email}`);
      console.log(`   Name: ${user.name || 'N/A'}`);
      console.log(`   Role: ${user.role || 'USER'}`);
      console.log(`   University Admin: ${user.isUniversityAdmin || false}`);
      console.log(`   University Info: ${user.university ? JSON.stringify(user.university) : 'None'}`);
      console.log(`   Created: ${user.createdAt}`);
      console.log(`   ID: ${user._id}`);
      console.log();
    });

    await mongoose.disconnect();
    console.log('Database connection closed');

  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

listUsers();