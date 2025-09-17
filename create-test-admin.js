require('dotenv').config();
const path = require('path');
require('module-alias')({ base: path.resolve(__dirname) });
const bcrypt = require('bcryptjs');
const { User } = require('./api/db/models');
const { connectDb } = require('./api/db');

const createTestAdmin = async () => {
  try {
    await connectDb();
    console.log('Connected to database');

    const adminData = {
      email: 'testadmin@university.edu',
      username: 'testadmin',
      name: 'Test Admin',
      password: 'admin123',
      role: 'SUPER_ADMIN',
      provider: 'local'
    };

    // Check if user already exists
    const existingUser = await User.findOne({ email: adminData.email });
    if (existingUser) {
      console.log('User already exists, updating password...');
      existingUser.password = bcrypt.hashSync(adminData.password, 10);
      await existingUser.save();
      console.log('Password updated successfully');
    } else {
      // Create new admin user
      const hashedPassword = bcrypt.hashSync(adminData.password, 10);
      const newUser = new User({
        ...adminData,
        password: hashedPassword
      });

      await newUser.save();
      console.log('Test admin user created successfully');
    }

    console.log('Admin credentials:');
    console.log('Email: testadmin@university.edu');
    console.log('Password: admin123');
    console.log('Role: SUPER_ADMIN');

    process.exit(0);
  } catch (error) {
    console.error('Error creating test admin:', error);
    process.exit(1);
  }
};

createTestAdmin();