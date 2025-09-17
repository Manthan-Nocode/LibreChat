// Simple WebSocket test script
const io = require('socket.io-client');

// Test without authentication
console.log('Testing WebSocket without authentication...');
const socket1 = io('http://localhost:3080', {
  timeout: 5000,
  forceNew: true
});

socket1.on('connect', () => {
  console.log('✓ Connected without auth (unexpected)');
  socket1.disconnect();
});

socket1.on('connect_error', (error) => {
  console.log('✓ Auth required error:', error.message);
  
  // Test with fake token
  console.log('Testing WebSocket with fake token...');
  const socket2 = io('http://localhost:3080', {
    auth: { token: 'fake-token' },
    timeout: 5000,
    forceNew: true
  });

  socket2.on('connect', () => {
    console.log('✓ Connected with fake token (unexpected)');
    socket2.disconnect();
  });

  socket2.on('connect_error', (error) => {
    console.log('✓ Fake token rejected:', error.message);
    console.log('WebSocket authentication is working correctly!');
    process.exit(0);
  });
});

setTimeout(() => {
  console.log('✗ Test timeout');
  process.exit(1);
}, 10000);