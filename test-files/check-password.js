const mongoose = require('mongoose');
const { User } = require('@librechat/data-schemas');

async function checkPassword() {
  try {
    await mongoose.connect('mongodb://localhost:27017/LibreChat');

    const user = await User.findOne({ email: 'manthantiwari@zohomail.in' });
    if (!user) {
      console.log('User not found');
      return;
    }

    console.log('User found:');
    console.log('Email:', user.email);
    console.log('Password hash:', user.password ? 'exists' : 'not set');
    console.log('Role:', user.role);
    console.log('ID:', user._id.toString());

    await mongoose.disconnect();
  } catch (error) {
    console.error('Error:', error.message);
  }
}

checkPassword();