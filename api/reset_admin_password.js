const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

async function resetAdminPassword() {
  try {
    // Connect to MongoDB
    await mongoose.connect('mongodb://127.0.0.1:27017/LibreChat');
    console.log('Connected to MongoDB');

    // Load User model schema
    const userSchema = new mongoose.Schema({
      email: { type: String, required: true, unique: true },
      password: { type: String, required: true },
      name: { type: String },
      role: { type: String, default: 'USER' },
      provider: { type: String, default: 'local' }
    });

    const User = mongoose.model('User', userSchema);
    const adminUser = await User.findOne({ email: 'manthantiwari@zohomail.in' });
    
    if (!adminUser) {
      console.log('Admin user not found');
      return;
    }

    console.log('Admin user found:', {
      email: adminUser.email,
      name: adminUser.name,
      role: adminUser.role,
      provider: adminUser.provider
    });

    // Reset password to 'password'
    const hashedPassword = await bcrypt.hash('password', 10);
    adminUser.password = hashedPassword;
    await adminUser.save();

    console.log('✅ Admin password reset successfully');
    console.log('📧 Email: manthantiwari@zohomail.in');
    console.log('🔑 Password: password');

  } catch (error) {
    console.error('Error resetting admin password:', error);
  } finally {
    await mongoose.disconnect();
  }
}

resetAdminPassword();