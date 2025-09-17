const jwt = require('jsonwebtoken');

// Get the token from login response
const token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4YTdiNjFkYjA3ZmU4MDM5MTQ2OWM0NyIsInVzZXJuYW1lIjoiIiwicHJvdmlkZXIiOiJsb2NhbCIsImVtYWlsIjoibWFudGhhbnRpd2FyaUB6b2hvbWFpbC5pbiIsInJvbGUiOiJTVVBFUl9BRE1JTiIsImlhdCI6MTc1NzUxMDY2NSwiZXhwIjoxNzU3NTExNTY1fQ.fwRfO1U9rMM3PuhBLnCwW-usSQrcjGquI9W3K5YL4Ds";

try {
  const decoded = jwt.decode(token, { complete: true });
  console.log('JWT Header:', JSON.stringify(decoded.header, null, 2));
  console.log('JWT Payload:', JSON.stringify(decoded.payload, null, 2));
  
  // Check if token is valid
  const verified = jwt.verify(token, process.env.JWT_SECRET || 'default-secret');
  console.log('Token Verification: SUCCESS');
  console.log('Verified Payload:', JSON.stringify(verified, null, 2));
  
} catch (error) {
  console.error('JWT Analysis Error:', error.message);
}