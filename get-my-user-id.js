const mongoose = require('mongoose');
const { User } = require('./api/db/models');

async function getUserId() {
  try {
    // Connect to MongoDB
    await mongoose.connect('mongodb://localhost:27017/librechat', {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    console.log('Connected to MongoDB');

    // Find user with the provided email
    let user = await User.findOne({ email: 'manthantiwari@zohomail.in' });

    // If not found, try other variations
    if (!user) {
      user = await User.findOne({ email: 'manthantiwari@zohomail.in' });
    }
    if (!user) {
      user = await User.findOne({ name: /manthan/i });
    }
    if (!user) {
      user = await User.findOne({ role: 'SUPER_ADMIN' });
    }

    // If still not found, list first 5 users
    if (!user) {
      console.log('\n📋 Listing first 5 users:');
      const users = await User.find().limit(5);
      users.forEach(u => {
        console.log(`- ${u.name} (${u.email}): ${u.role}`);
      });
    }

    if (user) {
      console.log('\n👤 User Found:');
      console.log('ID:', user._id.toString());
      console.log('Name:', user.name);
      console.log('Email:', user.email);
      console.log('Role:', user.role);
      console.log('isUniversityAdmin:', user.isUniversityAdmin || false);
      console.log('isSuperAdmin:', user.role === 'SUPER_ADMIN');

      // Return user info for testing
      return {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        isUniversityAdmin: user.isUniversityAdmin || false,
        isSuperAdmin: user.role === 'SUPER_ADMIN'
      };
    } else {
      console.log('\n❌ User not found');
      return null;
    }

  } catch (error) {
    console.error('Error:', error.message);
    return null;
  } finally {
    await mongoose.connection.close();
  }
}

getUserId().then(console.log).catch(console.error);