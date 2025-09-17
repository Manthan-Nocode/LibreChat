const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { SystemRoles } = require('librechat-data-provider');

// Connect to MongoDB
mongoose.connect('mongodb://localhost:27017/LibreChat', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

// User Schema
const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  name: { type: String, required: true },
  username: { type: String, required: true },
  role: { type: String, default: 'USER' },
  provider: { type: String, default: 'local' },
  emailVerified: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', UserSchema);

async function createAdminUser() {
  try {
    console.log('🔍 Checking for existing admin user...');
    
    // Check if admin user already exists
    let adminUser = await User.findOne({ email: 'admin@university.edu' });
    
    if (adminUser) {
      console.log('✅ Admin user already exists:');
      console.log('   Email:', adminUser.email);
      console.log('   Name:', adminUser.name);
      console.log('   Role:', adminUser.role);
      console.log('   ID:', adminUser._id);
      return;
    }
    
    console.log('📝 Creating new admin user...');
    
    // Create admin user
    const salt = bcrypt.genSaltSync(10);
    const hashedPassword = bcrypt.hashSync('admin123', salt);
    
    adminUser = new User({
      email: 'admin@university.edu',
      password: hashedPassword,
      name: 'University Admin',
      username: 'admin',
      role: SystemRoles.ADMIN,
      provider: 'local',
      emailVerified: true
    });
    
    await adminUser.save();
    
    console.log('✅ Admin user created successfully:');
    console.log('   Email: admin@university.edu');
    console.log('   Password: admin123');
    console.log('   Name: University Admin');
    console.log('   Role:', adminUser.role);
    console.log('   ID:', adminUser._id);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

// Run the function
createAdminUser();