const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/librechat', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

const User = require('./api/models/index').User;

async function createTestUser() {
  try {
    // Check if user already exists
    const existingUser = await User.findOne({ email: 'sarah.johnson@extensionlabs.edu' });
    if (existingUser) {
      console.log('User already exists, updating to faculty...');
      existingUser.role = 'FACULTY';
      existingUser.university = {
        department: 'Computer Science',
        status: 'active',
        position: 'Associate Professor',
        joinDate: new Date()
      };
      await existingUser.save();
      console.log('✅ User updated successfully!');
      console.log('User details:', {
        id: existingUser._id,
        email: existingUser.email,
        role: existingUser.role,
        department: existingUser.university?.department
      });
    } else {
      console.log('Creating new faculty user...');
      const hashedPassword = await bcrypt.hash('faculty123', 10);
      
      const newUser = new User({
        name: 'Dr. Sarah Johnson',
        email: 'sarah.johnson@extensionlabs.edu',
        password: hashedPassword,
        role: 'FACULTY',
        provider: 'local',
        emailVerified: true,
        university: {
          department: 'Computer Science',
          status: 'active',
          position: 'Associate Professor',
          joinDate: new Date()
        }
      });
      
      await newUser.save();
      console.log('✅ Test faculty user created successfully!');
      console.log('User details:', {
        id: newUser._id,
        email: newUser.email,
        role: newUser.role,
        department: newUser.university?.department,
        emailVerified: newUser.emailVerified
      });
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error creating test user:', error);
    process.exit(1);
  }
}

createTestUser();