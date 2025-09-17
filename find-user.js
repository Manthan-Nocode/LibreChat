const mongoose = require('mongoose');
const { User } = require('./api/db/models');

async function findUser() {
  try {
    // Connect to MongoDB with correct database name
    await mongoose.connect('mongodb://localhost:27017/LibreChat', {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    console.log('Connected to LibreChat database');

    // Search for user by email
    let user = await User.findOne({ email: 'manthantiwari@zohomail.in' });

    if (!user) {
      console.log('User not found by email, searching by name...');
      user = await User.findOne({ name: /manthan/i });
    }

    if (!user) {
      console.log('User not found by name, searching for SUPER_ADMIN...');
      user = await User.findOne({ role: 'SUPER_ADMIN' });
    }

    if (!user) {
      console.log('No SUPER_ADMIN found, listing first 3 users:');
      const users = await User.find().limit(3);
      users.forEach(u => {
        console.log(`- ${u.name} (${u.email}): ${u.role}`);
      });
    } else {
      console.log('\n👤 User Found:');
      console.log('ID:', user._id.toString());
      console.log('Name:', user.name);
      console.log('Email:', user.email);
      console.log('Role:', user.role);
      console.log('isUniversityAdmin:', user.isUniversityAdmin || false);
      console.log('isSuperAdmin:', user.role === 'SUPER_ADMIN');
    }

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await mongoose.connection.close();
  }
}

findUser().catch(console.error);