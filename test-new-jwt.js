const fetch = require('node-fetch');
const jwt = require('jsonwebtoken');

const testNewTokenGeneration = async () => {
  console.log('🔐 Testing NEW JWT token generation...');
  
  try {
    // Login to get fresh token
    const loginResponse = await fetch('http://localhost:3080/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'manthantiwari@zohomail.in',
        password: 'Man@2023than'
      })
    });
    
    const loginData = await loginResponse.json();
    
    if (!loginData.token) {
      console.log('❌ No token received from login');
      return;
    }
    
    const token = loginData.token;
    console.log('✅ Fresh token received');
    console.log('Token (first 50 chars):', token.substring(0, 50) + '...');
    
    // Decode and verify the new token
    const JWT_SECRET = '22a310728796886ad8f6333ad8d4e50d9e96036eb2c5d8cf89ae5a2efabe03db';
    
    try {
      const decoded = jwt.decode(token, { complete: true });
      console.log('\n📋 New Token Header:', JSON.stringify(decoded.header, null, 2));
      console.log('\n📋 New Token Payload:', JSON.stringify(decoded.payload, null, 2));
      
      // Try verification with all combinations
      const verificationAttempts = [
        { name: 'With issuer/audience', options: { algorithms: ['HS512', 'HS256'], issuer: 'librechat', audience: 'librechat-users' } },
        { name: 'Without issuer/audience', options: { algorithms: ['HS512', 'HS256'] } },
        { name: 'Default algorithm', options: {} },
        { name: 'HS256 only', options: { algorithms: ['HS256'] } }
      ];
      
      for (const attempt of verificationAttempts) {
        try {
          const verified = jwt.verify(token, JWT_SECRET, attempt.options);
          console.log(`\n✅ Token verification successful (${attempt.name})`);
          console.log('Verified payload:', JSON.stringify(verified, null, 2));
          
          // Test the API with this verified token
          console.log(`\n🔧 Testing API with verified token...`);
          const apiResponse = await fetch('http://localhost:3080/api/user', {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          });
          
          console.log('API response status:', apiResponse.status);
          if (apiResponse.status === 200) {
            const apiData = await apiResponse.json();
            console.log('✅ API call successful!');
            console.log('User data:', JSON.stringify(apiData, null, 2));
            return; // Success!
          } else {
            console.log('❌ API call failed even with verified token');
            const errorText = await apiResponse.text();
            console.log('Error response:', errorText);
          }
          
          break;
        } catch (verifyError) {
          console.log(`❌ ${attempt.name} failed:`, verifyError.message);
        }
      }
      
    } catch (decodeError) {
      console.log('❌ Token decode failed:', decodeError.message);
    }
    
  } catch (error) {
    console.log('❌ Test failed:', error.message);
  }
};

testNewTokenGeneration();
