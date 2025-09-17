const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Connect to MongoDB
mongoose.connect('mongodb://localhost:27017/LibreChat', {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => {
  console.log('Connected to MongoDB');
  
  // Define User schema (simplified)
  const userSchema = new mongoose.Schema({
    name: String,
    email: String,
    password: String,
    role: String,
    provider: String,
    emailVerified: Boolean,
    university: {
      department: String,
      status: String,
      position: String,
      joinDate: Date
    }
  });
  
  const User = mongoose.model('User', userSchema);
  
  // Create test faculty user
  async function createTestUser() {
    try {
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
      
      const savedUser = await newUser.save();
      console.log('✅ Test user created successfully:');
      console.log('ID:', savedUser._id);
      console.log('Name:', savedUser.name);
      console.log('Email:', savedUser.email);
      console.log('Role:', savedUser.role);
      console.log('Department:', savedUser.university.department);
      
      mongoose.connection.close();
    } catch (error) {
      console.error('Error creating user:', error);
      mongoose.connection.close();
    }
  }
  
  createTestUser();
}).catch(err => {
  console.error('Failed to connect to MongoDB:', err);
});