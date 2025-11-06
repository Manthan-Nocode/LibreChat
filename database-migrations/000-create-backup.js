/**
 * Backup Script: Creates a full backup before running migrations
 * 
 * Usage: node database-migrations/000-create-backup.js
 */

const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function createBackup() {
  try {
    console.log('🚀 Starting backup process...\n');
    
    // Connect to MongoDB
    const mongoURI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/LibreChat';
    await mongoose.connect(mongoURI);
    console.log('✅ Connected to MongoDB');
    
    // Create backup directory if it doesn't exist
    const backupDir = path.join(__dirname, '..', 'database-backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    
    // Get collections
    const User = mongoose.connection.collection('users');
    const Conversation = mongoose.connection.collection('conversations');
    const Message = mongoose.connection.collection('messages');
    const Company = mongoose.connection.collection('companies');
    
    console.log('\n📦 Backing up collections...');
    
    // Backup all data
    const users = await User.find({}).toArray();
    console.log(`   ✅ Users: ${users.length} records`);
    
    const conversations = await Conversation.find({}).toArray();
    console.log(`   ✅ Conversations: ${conversations.length} records`);
    
    const messages = await Message.find({}).toArray();
    console.log(`   ✅ Messages: ${messages.length} records`);
    
    const companies = await Company.find({}).toArray();
    console.log(`   ✅ Companies: ${companies.length} records`);
    
    // Create backup object
    const backup = {
      timestamp: new Date().toISOString(),
      mongoURI: mongoURI.replace(/\/\/.*@/, '//<credentials>@'), // Hide credentials
      collections: {
        users: {
          count: users.length,
          data: users
        },
        conversations: {
          count: conversations.length,
          data: conversations
        },
        messages: {
          count: messages.length,
          data: messages
        },
        companies: {
          count: companies.length,
          data: companies
        }
      }
    };
    
    // Save backup file
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = path.join(backupDir, `pre-migration-backup-${timestamp}.json`);
    
    console.log('\n💾 Writing backup file...');
    fs.writeFileSync(filename, JSON.stringify(backup, null, 2));
    
    console.log('\n✅ Backup completed successfully!');
    console.log(`📁 Backup saved to: ${filename}`);
    console.log(`📊 Total size: ${(fs.statSync(filename).size / 1024 / 1024).toFixed(2)} MB`);
    
    console.log('\n📋 Summary:');
    console.log(`   Users: ${users.length}`);
    console.log(`   Conversations: ${conversations.length}`);
    console.log(`   Messages: ${messages.length}`);
    console.log(`   Companies: ${companies.length}`);
    
    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
    
  } catch (error) {
    console.error('\n❌ Backup failed:', error);
    throw error;
  }
}

createBackup()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
