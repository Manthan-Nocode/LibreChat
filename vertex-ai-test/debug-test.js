console.log('🔍 Environment Check');
console.log('Node version:', process.version);
console.log('Current directory:', process.cwd());

// Check if .env is loading
require('dotenv').config();
console.log('SUPABASE_URL loaded:', !!process.env.SUPABASE_URL);
console.log('GOOGLE_PROJECT_ID loaded:', !!process.env.GOOGLE_PROJECT_ID);

// Test Express
try {
  console.log('📦 Loading Express...');
  const express = require('express');
  console.log('✅ Express loaded successfully');
  
  console.log('🔧 Creating Express app...');
  const app = express();
  console.log('✅ Express app created');
  
  const PORT = 3082; // Use different port
  
  console.log(`🚀 Starting server on port ${PORT}...`);
  const server = app.listen(PORT, () => {
    console.log(`✅ Server is listening on http://localhost:${PORT}`);
    
    // Test basic HTTP request
    const http = require('http');
    const options = {
      hostname: 'localhost',
      port: PORT,
      path: '/',
      method: 'GET'
    };
    
    setTimeout(() => {
      console.log('🧪 Testing server...');
      const req = http.request(options, (res) => {
        console.log(`✅ Server responded with status: ${res.statusCode}`);
        server.close(() => {
          console.log('🏁 Test completed successfully');
          process.exit(0);
        });
      });
      
      req.on('error', (error) => {
        console.log('❌ Request error:', error.message);
        server.close();
        process.exit(1);
      });
      
      req.end();
    }, 1000);
  });
  
  server.on('error', (error) => {
    console.log('❌ Server error:', error.message);
    process.exit(1);
  });
  
} catch (error) {
  console.log('❌ Error:', error.message);
  process.exit(1);
}