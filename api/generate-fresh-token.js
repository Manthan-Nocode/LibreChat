const { User } = require('./db/models');
const { SystemRoles } = require('librechat-data-provider');
const mongoose = require('mongoose');
const path = require('path');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

// Generate fresh JWT token for manthantiwari@zohomail.in
async function generateFreshToken() {
  try {
    // Connect to MongoDB
    if (!process.env.MONGO_URI) {
      console.error('❌ MONGO_URI not found in environment variables');
      return;
    }

    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ Connected to MongoDB');

    // Find the user
    console.log('🔍 Looking for user: manthantiwari@zohomail.in');
    const user = await User.findOne({ email: 'manthantiwari@zohomail.in' });
    
    if (!user) {
      console.error('❌ User not found in database');
      return;
    }

    console.log('📊 User data:');
    console.log('ID:', user._id);
    console.log('Name:', user.name);
    console.log('Email:', user.email);
    console.log('Current Role:', user.role);
    console.log('Is Enabled:', user.isEnabled);

    // Generate fresh JWT token
    const tokenPayload = {
      id: user._id.toString(),
      username: user.username || '',
      provider: user.provider,
      email: user.email,
      role: user.role
    };

    const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, { 
      expiresIn: '15m' 
    });

    console.log('\n🔑 Generated Fresh JWT Token:');
    console.log('Token:', token);
    console.log('Payload:', tokenPayload);

    // Save token to file for easy testing
    const fs = require('fs');
    const tokenData = {
      token: token,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role
      },
      generatedAt: new Date().toISOString()
    };

    fs.writeFileSync('../fresh_token.json', JSON.stringify(tokenData, null, 2));
    console.log('\n💾 Token saved to fresh_token.json');

    return token;

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

// Run the token generation
console.log('🔑 Generating Fresh JWT Token for manthantiwari@zohomail.in');
console.log('=' * 60);
generateFreshToken();