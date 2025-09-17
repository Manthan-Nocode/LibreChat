const jwt = require('jsonwebtoken');

// The token from login
const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4YmY1MjZhMTA4NTlhZjI5MDAzMGY1ZiIsInVzZXJuYW1lIjoiYWRtaW4iLCJwcm92aWRlciI6ImxvY2FsIiwiZW1haWwiOiJhZG1pbkB1bml2ZXJzaXR5LmVkdSIsImlhdCI6MTc1NzQyNDE5MywiZXhwIjoxNzU3NDI1MDkzfQ.r89P6jVh8kjjKPrpPPoLVYPtLrNpi-IG7JSWgx37UM0';

// The secret from .env
const secret = '22a310728796886ad8f6333ad8d4e50d9e96036eb2c5d8cf89ae5a2efabe03db';

console.log('Testing JWT verification...');

try {
  const decoded = jwt.verify(token, secret, {
    algorithms: ['HS256'],
    issuer: 'librechat',
    audience: 'librechat-users'
  });
  
  console.log('✅ Token verified successfully:');
  console.log('Decoded:', decoded);
  
} catch (error) {
  console.log('❌ Token verification failed:', error.message);
  
  // Try without issuer/audience validation
  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: ['HS256']
    });
    
    console.log('✅ Token verified without issuer/audience:');
    console.log('Decoded:', decoded);
    
  } catch (error2) {
    console.log('❌ Token verification failed without issuer/audience:', error2.message);
  }
}