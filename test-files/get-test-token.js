const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { User } = require('@librechat/data-schemas');
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

async function getToken() {
  try {
    await mongoose.connect('mongodb://localhost:27017/LibreChat');

    const user = await User.findOne({ email: 'manthantiwari@zohomail.in' });
    if (!user) {
      console.log('User not found');
      return;
    }

    const token = jwt.sign(
      { id: user._id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    console.log('JWT Token:', token);
    console.log('User ID:', user._id.toString());
    console.log('User Role:', user.role);

    await mongoose.disconnect();
  } catch (error) {
    console.error('Error:', error.message);
  }
}

getToken();