const jwt = require('jsonwebtoken');

const debugToken = () => {
  console.log('🔍 Debugging JWT token...');
  
  const JWT_SECRET = '22a310728796886ad8f6333ad8d4e50d9e96036eb2c5d8cf89ae5a2efabe03db';
  
  // This is the token from the login response (you'll need to update this with actual token)
  const testToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4YTdiNjFkYjA3ZmU4MDM5MTQ2OWM0NyIsImVtYWlsIjoibWFudGhhbnRpd2FyaUB6b2hvbWFpbC5pbiIsImlhdCI6MTc1Nzk1MTEzMywiZXhwIjoxNzU3OTU4MzMzLCJhdWQiOiJsaWJyZWNoYXQtdXNlcnMiLCJpc3MiOiJsaWJyZWNoYXQifQ.TKS_xgtlJv-wTWCcTLBv0fD8e_OV3YUJgjB3tKfM8mw';
  
  try {
    // Decode without verification first
    const decoded = jwt.decode(testToken, { complete: true });
    console.log('\n📋 Token Header:', JSON.stringify(decoded.header, null, 2));
    console.log('\n📋 Token Payload:', JSON.stringify(decoded.payload, null, 2));
    
    // Verify with secret
    try {
      const verified = jwt.verify(testToken, JWT_SECRET, {
        algorithms: ['HS512', 'HS256'],
        issuer: 'librechat',
        audience: 'librechat-users'
      });
      console.log('\n✅ Token verification successful');
      console.log('Verified payload:', JSON.stringify(verified, null, 2));
    } catch (verifyError) {
      console.log('\n❌ Token verification failed:', verifyError.message);
      
      // Try without issuer/audience validation
      try {
        const verified2 = jwt.verify(testToken, JWT_SECRET, {
          algorithms: ['HS512', 'HS256']
        });
        console.log('\n✅ Token verification (no iss/aud) successful');
        console.log('Verified payload:', JSON.stringify(verified2, null, 2));
      } catch (verifyError2) {
        console.log('\n❌ Token verification (no iss/aud) failed:', verifyError2.message);
        
        // Try with different algorithms
        try {
          const verified3 = jwt.verify(testToken, JWT_SECRET);
          console.log('\n✅ Token verification (default algo) successful');
          console.log('Verified payload:', JSON.stringify(verified3, null, 2));
        } catch (verifyError3) {
          console.log('\n❌ Token verification (default algo) failed:', verifyError3.message);
        }
      }
    }
    
  } catch (error) {
    console.log('❌ Token decode failed:', error.message);
  }
};

debugToken();
