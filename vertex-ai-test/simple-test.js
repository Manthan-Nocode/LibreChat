const http = require('http');

console.log('🧪 Simple RAG Service Health Test');

const options = {
  hostname: 'localhost',
  port: 3081,
  path: '/health',
  method: 'GET'
};

const req = http.request(options, (res) => {
  console.log(`✅ Status Code: ${res.statusCode}`);
  
  let data = '';
  res.on('data', (chunk) => {
    data += chunk;
  });
  
  res.on('end', () => {
    console.log('📊 Response:', data);
    console.log('🎉 RAG Service is working!');
  });
});

req.on('error', (error) => {
  console.log('❌ Request failed:', error.message);
  console.log('💡 Make sure RAG service is running on port 3081');
});

req.end();