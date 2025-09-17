const mongoose = require('mongoose');
const { User } = require('./api/db/models');

async function getUserDetails() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/LibreChat');

    const user = await User.findOne({ email: 'manthantiwari@zohomail.in' });

    if (user) {
      console.log('👤 User Found:');
      console.log('ID:', user._id.toString());
      console.log('Name:', user.name);
      console.log('Email:', user.email);
      console.log('Role:', user.role);
      console.log('isUniversityAdmin:', user.isUniversityAdmin || false);
      console.log('isSuperAdmin:', user.role === 'SUPER_ADMIN');
      console.log('Provider:', user.provider);

      // Check if user has password set
      console.log('Has password:', !!(user.password));

      // Return user info for testing
      console.log('\n📋 User object for testing:');
      const userInfo = {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        isUniversityAdmin: user.isUniversityAdmin || false,
        isSuperAdmin: user.role === 'SUPER_ADMIN',
        provider: user.provider
      };
      console.log(JSON.stringify(userInfo, null, 2));

      return userInfo;
    }

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await mongoose.connection.close();
  }
}

getUserDetails();