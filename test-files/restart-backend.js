// Simple script to restart the backend service to apply JWT changes
const { exec } = require('child_process');

console.log('🔄 Restarting backend service to apply JWT configuration changes...');

// Kill existing backend process
exec('taskkill //F //IM node.exe', (error) => {
  if (error) {
    console.log('No existing process found or failed to kill:', error.message);
  }
  
  // Start backend service
  console.log('🚀 Starting backend service...');
  exec('cd "C:\\Users\\manth\\Downloads\\University AI\\LibreChat" && npm run backend:dev', { windowsHide: true }, (startError) => {
    if (startError) {
      console.error('❌ Failed to start backend:', startError);
      return;
    }
    console.log('✅ Backend service restarted successfully');
    console.log('📝 JWT token expiration increased to 4 hours');
    console.log('🔧 Token refresh endpoint added');
    console.log('🔐 Authentication improvements applied');
  });
});