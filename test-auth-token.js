const jwt = require('jsonwebtoken');

// Get JWT secret from environment
require('dotenv').config();
const JWT_SECRET = process.env.JWT_SECRET || '22a310728796886ad8f6333ad8d4e50d9e96036eb2c5d8cf89ae5a2efabe03db';

// Create test user payload
const testUser = {
  _id: '68a7b61db07fe80391469c47',
  email: 'manthantiwari@zohomail.in',
  name: 'Manthan Tiwari',
  role: 'SUPER_ADMIN',
  isUniversityAdmin: true
};

// Generate token
const token = jwt.sign({
  sub: testUser._id.toString(),
  userId: testUser._id.toString(),
  email: testUser.email,
  role: testUser.role,
  isAdmin: ['ADMIN', 'SUPER_ADMIN'].includes(testUser.role),
  isUniversityAdmin: testUser.isUniversityAdmin,
  tokenType: 'access',
  tokenVersion: '2.0'
}, JWT_SECRET, { algorithm: 'HS512', expiresIn: '1h' });

console.log('Generated Token:');
console.log(token);
console.log('\nUse this token to test the verify-access endpoint:');
console.log(`curl -H "Authorization: Bearer ${token}" http://localhost:3090/api/university/admin/verify-access`);