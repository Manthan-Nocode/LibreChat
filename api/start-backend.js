#!/usr/bin/env node

// Simple backend startup script for Windows
require('dotenv').config({ path: '../.env' });

// Set default environment variables
process.env.NODE_ENV = process.env.NODE_ENV || 'development';
process.env.HOST = process.env.HOST || 'localhost';
process.env.PORT = process.env.PORT || '3080';
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/LibreChat';

console.log('Starting backend server...');
console.log('Environment:', {
  NODE_ENV: process.env.NODE_ENV,
  HOST: process.env.HOST,
  PORT: process.env.PORT,
  MONGO_URI: process.env.MONGO_URI ? '***' : 'NOT SET'
});

// Start the server
require('./server/index.js');