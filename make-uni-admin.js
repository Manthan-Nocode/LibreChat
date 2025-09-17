const mongoose = require('mongoose');
require('dotenv').config();

// Define a simple User schema for this update
const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  name: { type: String },
  role: { type: String, default: 'USER' },
  isUniversityAdmin: { type: Boolean, default: false }
}, {
  timestamps: true,
  strict: false // Allow extra fields
});

const User = mongoose.model('User', userSchema);

async function makeUserUniversityAdmin() {
  try {
    // Connect to MongoDB
    const mongoURI = process.env.MONGO_URI || 'mongodb://localhost:27017/librechat';
    await mongoose.connect(mongoURI);
    console.log('Connected to MongoDB');

    // Find and update the user
    const user = await User.findOne({ email: 'manthantiwari@zohomail.in' });

    if (!user) {
      console.log('❌ User not found: manthantiwari@zohomail.in');
      return;
    }

    console.log('📋 Current user status:');
    console.log('   Email:', user.email);
    console.log('   Name:', user.name);
    console.log('   Role:', user.role);
    console.log('   Is University Admin:', user.isUniversityAdmin);

    // Update user to be university admin
    user.isUniversityAdmin = true;
    await user.save();

    console.log('\n✅ User updated successfully!');
    console.log('📋 New user status:');
    console.log('   Email:', user.email);
    console.log('   Name:', user.name);
    console.log('   Role:', user.role);
    console.log('   Is University Admin:', user.isUniversityAdmin);

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.connection.close();
    console.log('\n🔌 Database connection closed');
    process.exit(0);
  }
}

makeUserUniversityAdmin();