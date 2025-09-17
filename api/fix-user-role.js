const { User } = require('./db/models');
const { SystemRoles } = require('librechat-data-provider');
const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

// Fix user role for manthantiwari@zohomail.in
async function fixUserRole() {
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

    console.log('📊 Current user data:');
    console.log('ID:', user._id);
    console.log('Name:', user.name);
    console.log('Email:', user.email);
    console.log('Current Role:', user.role);
    console.log('Provider:', user.provider);
    console.log('Email Verified:', user.emailVerified);
    console.log('Is Enabled:', user.isEnabled);

    // Check if user should be SUPER_ADMIN based on environment
    const superAdminEmail = process.env.SUPER_ADMIN_EMAIL;
    console.log('\n🔧 Environment Configuration:');
    console.log('SUPER_ADMIN_EMAIL:', superAdminEmail);
    console.log('User matches SUPER_ADMIN_EMAIL:', user.email === superAdminEmail);

    if (user.email === superAdminEmail && user.role !== SystemRoles.SUPER_ADMIN) {
      console.log('\n🚀 Fixing user role to SUPER_ADMIN...');
      
      // Update user role
      user.role = SystemRoles.SUPER_ADMIN;
      user.isEnabled = true;
      
      await user.save();
      
      console.log('✅ User role updated successfully');
      console.log('New Role:', user.role);
      console.log('Is Enabled:', user.isEnabled);
    } else {
      console.log('\n✅ User role is already correct or no match needed');
    }

    // Test admin endpoints after fix
    console.log('\n🧪 Testing admin access after role fix...');
    
    // Get a fresh token by simulating login
    const token = require('jsonwebtoken').sign(
      {
        id: user._id,
        username: user.username || '',
        provider: user.provider,
        email: user.email,
        role: user.role
      },
      process.env.JWT_SECRET,
      { expiresIn: '15m' }
    );

    console.log('✅ Generated fresh JWT token');
    console.log('Token payload:', {
      id: user._id,
      email: user.email,
      role: user.role
    });

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

// Run the fix
console.log('🔧 Fixing User Role for manthantiwari@zohomail.in');
console.log('=' * 60);
fixUserRole();