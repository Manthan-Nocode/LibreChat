const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Middleware to log all API requests
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.url} - User-Agent: ${req.get('User-Agent')?.substring(0, 50)}...`);
  
  // Log headers for specific problematic endpoints
  if (req.url.includes('/api/user') || req.url.includes('/api/roles') || req.url.includes('/api/tags')) {
    console.log(`  Headers:`, {
      authorization: req.get('Authorization') ? 'Bearer [PRESENT]' : 'MISSING',
      'content-type': req.get('Content-Type'),
      'x-requested-with': req.get('X-Requested-With')
    });
  }
  
  next();
});

// Simple test endpoint
app.get('/api/debug', (req, res) => {
  res.json({ 
    message: 'Debug server running',
    timestamp: new Date().toISOString(),
    headers: req.headers
  });
});

const PORT = 3081;
app.listen(PORT, () => {
  console.log(`🔍 Debug API monitor running on http://localhost:${PORT}`);
  console.log('This will show all API requests that might be causing the flashing issue');
  console.log('Press Ctrl+C to stop monitoring');
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Stopping debug monitor...');
  process.exit(0);
});
