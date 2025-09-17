const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { logger } = require('@librechat/data-schemas');

/**
 * Password Reset Utility for Manthan Tiwari
 * Resolves authentication issue for SUPER_ADMIN account
 */

async function resetPassword() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/LibreChat');
    console.log('✅ Connected to MongoDB');

    // Load User model schema
    const userSchema = new mongoose.Schema({
      email: { type: String, required: true, unique: true },
      password: { type: String, required: true },
      name: { type: String },
      role: { type: String, default: 'USER' },
      provider: { type: String, default: 'local' }
    });

    const User = mongoose.model('User', userSchema);

    // Find user by email
    const user = await User.findOne({ email: 'manthantiwari@zohomail.in' });

    if (!user) {
      console.error('❌ User not found');
      return;
    }

    console.log('🔍 User found:');
    console.log('- Name:', user.name);
    console.log('- Email:', user.email);
    console.log('- Role:', user.role);
    console.log('- Current password:', user.password ? '✅ Set' : '❌ Not set');

    // Generate new password hash
    const newPassword = 'Man@2023than';
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

    // Update user password
    user.password = hashedPassword;
    await user.save();

    console.log('✅ Password reset successfully!');
    console.log('🔑 New password:', newPassword);
    console.log('📧 Email:', user.email);
    console.log('👤 Role:', user.role);
    console.log('🆔 User ID:', user._id);

    // Verify the update
    const updatedUser = await User.findOne({ email: 'manthantiwari@zohomail.in' });
    console.log('✅ Verification - Password is now:', updatedUser.password ? '✅ Set' : '❌ Not set');

  } catch (error) {
    console.error('❌ Error resetting password:', error);
    logger.error('Password reset error:', error);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
  }
}

// Execute the password reset
resetPassword();