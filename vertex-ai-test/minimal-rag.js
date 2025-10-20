require('dotenv').config();
const express = require('express');

const app = express();
const PORT = 3081;

app.use(express.json());

// Simple health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    service: 'UNIAI RAG MVP',
    timestamp: new Date().toISOString()
  });
});

// Test endpoint
app.get('/test', (req, res) => {
  res.json({ 
    message: 'RAG service is working!',
    env_loaded: !!process.env.SUPABASE_URL
  });
});

app.listen(PORT, () => {
  console.log(`
🚀 UNIAI RAG Minimal Test Service Started!
📡 Server: http://localhost:${PORT}
🧪 Test endpoint: http://localhost:${PORT}/test
  `);
});

process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});