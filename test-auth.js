const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
require('dotenv').config();

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/librechat', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

const { User } = require('./api/models');

async function testAuth() {
  try {
    // Find the super admin user
    const user = await User.findOne({ email: 'elena.rodriguez@extensionlabs.edu' });

    if (!user) {
      console.log('User not found');
      return;
    }

    console.log('Found user:', {
      id: user._id,
      email: user.email,
      role: user.role,
      isUniversityAdmin: user.isUniversityAdmin
    });

    // Generate a JWT token
    const token = jwt.sign(
      {
        userId: user._id.toString(),
        email: user.email,
        role: user.role,
        name: user.name
      },
      process.env.JWT_SECRET,
      {
        expiresIn: '1h',
        issuer: 'librechat',
        audience: 'librechat-users'
      }
    );

    console.log('Generated token:', token);

    // Test the endpoint with this token
    const response = await fetch('http://localhost:3080/api/university/admin/verify-access', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('Response status:', response.status);
    console.log('Response body:', await response.text());

  } catch (error) {
    console.error('Error:', error);
  } finally {
    mongoose.connection.close();
  }
}

testAuth();