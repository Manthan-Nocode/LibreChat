/**
 * Migration: Add companyId fields to User, Conversation, and Message collections
 * 
 * This migration:
 * 1. Creates a default company if one doesn't exist
 * 2. Adds companyId to all existing users
 * 3. Adds companyId to conversations (batched for performance)
 * 4. Adds companyId to messages (batched for performance)
 * 5. Creates indexes for company-scoped queries
 * 
 * Usage:
 *   node database-migrations/001-add-company-fields.js
 *   node database-migrations/001-add-company-fields.js --dry-run
 *   node database-migrations/001-add-company-fields.js --batch-size=5000
 */

const mongoose = require('mongoose');
require('dotenv').config();

// Command line args
const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const batchSizeArg = args.find(arg => arg.startsWith('--batch-size='));
const BATCH_SIZE = batchSizeArg ? parseInt(batchSizeArg.split('=')[1]) : 10000;

console.log('🔧 Migration Configuration:');
console.log(`   Dry Run: ${isDryRun}`);
console.log(`   Batch Size: ${BATCH_SIZE}`);
console.log('');

// Connect to MongoDB
async function connectDB() {
  const mongoURI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/LibreChat';
  await mongoose.connect(mongoURI);
  console.log('✅ Connected to MongoDB');
}

// Create default company
async function createDefaultCompany() {
  const Company = mongoose.connection.collection('companies');
  
  const existingCompany = await Company.findOne({ domain: 'default.local' });
  
  if (existingCompany) {
    console.log('✅ Default company already exists:', existingCompany._id);
    return existingCompany._id;
  }
  
  if (isDryRun) {
    console.log('🔍 [DRY RUN] Would create default company');
    return new mongoose.Types.ObjectId(); // Return dummy ID for dry run
  }
  
  const defaultCompany = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Default Organization',
    domain: 'default.local',
    status: 'active',
    settings: {
      budgetLimit: 100000,
      quotaLimit: 1000000,
      enabledModels: ['gpt-3.5-turbo', 'gpt-4', 'gpt-4o', 'claude-3-5-sonnet-20241022'],
      complianceLevel: 'standard'
    },
    createdAt: new Date(),
    updatedAt: new Date()
  };
  
  await Company.insertOne(defaultCompany);
  console.log('✅ Created default company:', defaultCompany._id);
  return defaultCompany._id;
}

// Migrate users
async function migrateUsers(defaultCompanyId) {
  const User = mongoose.connection.collection('users');
  
  const count = await User.countDocuments({ companyId: { $exists: false } });
  console.log(`\n📊 Found ${count} users without companyId`);
  
  if (count === 0) {
    console.log('✅ All users already have companyId');
    return;
  }
  
  if (isDryRun) {
    console.log(`🔍 [DRY RUN] Would update ${count} users`);
    return;
  }
  
  const result = await User.updateMany(
    { companyId: { $exists: false } },
    { $set: { companyId: defaultCompanyId } }
  );
  
  console.log(`✅ Updated ${result.modifiedCount} users with companyId`);
}

// Migrate conversations (batched)
async function migrateConversations(defaultCompanyId) {
  const Conversation = mongoose.connection.collection('conversations');
  const User = mongoose.connection.collection('users');
  
  const totalCount = await Conversation.countDocuments({ companyId: { $exists: false } });
  console.log(`\n📊 Found ${totalCount} conversations without companyId`);
  
  if (totalCount === 0) {
    console.log('✅ All conversations already have companyId');
    return;
  }
  
  if (isDryRun) {
    console.log(`🔍 [DRY RUN] Would update ${totalCount} conversations in batches of ${BATCH_SIZE}`);
    return;
  }
  
  let processedCount = 0;
  let lastId = null;
  
  while (processedCount < totalCount) {
    const query = { companyId: { $exists: false } };
    if (lastId) query._id = { $gt: lastId };
    
    const batch = await Conversation.find(query)
      .sort({ _id: 1 })
      .limit(BATCH_SIZE)
      .toArray();
    
    if (batch.length === 0) break;
    
    // Prepare bulk operations
    const bulkOps = [];
    
    for (const convo of batch) {
      // Get companyId from user
      const user = await User.findOne({ _id: convo.user });
      const companyId = user?.companyId || defaultCompanyId;
      
      bulkOps.push({
        updateOne: {
          filter: { _id: convo._id },
          update: { $set: { companyId: companyId } }
        }
      });
    }
    
    if (bulkOps.length > 0) {
      const result = await Conversation.bulkWrite(bulkOps);
      processedCount += result.modifiedCount;
      console.log(`   Processed ${processedCount}/${totalCount} conversations...`);
    }
    
    lastId = batch[batch.length - 1]._id;
  }
  
  console.log(`✅ Updated ${processedCount} conversations with companyId`);
}

// Migrate messages (batched)
async function migrateMessages(defaultCompanyId) {
  const Message = mongoose.connection.collection('messages');
  const Conversation = mongoose.connection.collection('conversations');
  
  const totalCount = await Message.countDocuments({ companyId: { $exists: false } });
  console.log(`\n📊 Found ${totalCount} messages without companyId`);
  
  if (totalCount === 0) {
    console.log('✅ All messages already have companyId');
    return;
  }
  
  if (isDryRun) {
    console.log(`🔍 [DRY RUN] Would update ${totalCount} messages in batches of ${BATCH_SIZE}`);
    return;
  }
  
  let processedCount = 0;
  let lastId = null;
  
  // Cache for conversation companyIds
  const convoCache = new Map();
  
  while (processedCount < totalCount) {
    const query = { companyId: { $exists: false } };
    if (lastId) query._id = { $gt: lastId };
    
    const batch = await Message.find(query)
      .sort({ _id: 1 })
      .limit(BATCH_SIZE)
      .toArray();
    
    if (batch.length === 0) break;
    
    // Prepare bulk operations
    const bulkOps = [];
    
    for (const message of batch) {
      let companyId;
      
      // Try to get companyId from cache
      if (convoCache.has(message.conversationId)) {
        companyId = convoCache.get(message.conversationId);
      } else {
        // Get companyId from conversation
        const convo = await Conversation.findOne({ conversationId: message.conversationId });
        companyId = convo?.companyId || defaultCompanyId;
        convoCache.set(message.conversationId, companyId);
      }
      
      bulkOps.push({
        updateOne: {
          filter: { _id: message._id },
          update: { $set: { companyId: companyId } }
        }
      });
    }
    
    if (bulkOps.length > 0) {
      const result = await Message.bulkWrite(bulkOps);
      processedCount += result.modifiedCount;
      console.log(`   Processed ${processedCount}/${totalCount} messages...`);
    }
    
    lastId = batch[batch.length - 1]._id;
  }
  
  console.log(`✅ Updated ${processedCount} messages with companyId`);
}

// Create indexes
async function createIndexes() {
  console.log('\n📑 Creating indexes...');
  
  if (isDryRun) {
    console.log('🔍 [DRY RUN] Would create indexes:');
    console.log('   - users: { companyId: 1, email: 1 }');
    console.log('   - conversations: { companyId: 1, user: 1, updatedAt: -1 }');
    console.log('   - messages: { companyId: 1, conversationId: 1, createdAt: 1 }');
    return;
  }
  
  const User = mongoose.connection.collection('users');
  const Conversation = mongoose.connection.collection('conversations');
  const Message = mongoose.connection.collection('messages');
  
  try {
    await User.createIndex({ companyId: 1, email: 1 });
    console.log('✅ Created index: users(companyId, email)');
  } catch (err) {
    console.log('ℹ️  Index already exists: users(companyId, email)');
  }
  
  try {
    await Conversation.createIndex({ companyId: 1, user: 1, updatedAt: -1 });
    console.log('✅ Created index: conversations(companyId, user, updatedAt)');
  } catch (err) {
    console.log('ℹ️  Index already exists: conversations(companyId, user, updatedAt)');
  }
  
  try {
    await Message.createIndex({ companyId: 1, conversationId: 1, createdAt: 1 });
    console.log('✅ Created index: messages(companyId, conversationId, createdAt)');
  } catch (err) {
    console.log('ℹ️  Index already exists: messages(companyId, conversationId, createdAt)');
  }
}

// Main migration function
async function migrate() {
  try {
    console.log('🚀 Starting multi-tenant migration...\n');
    
    await connectDB();
    
    const defaultCompanyId = await createDefaultCompany();
    await migrateUsers(defaultCompanyId);
    await migrateConversations(defaultCompanyId);
    await migrateMessages(defaultCompanyId);
    await createIndexes();
    
    console.log('\n✅ Migration completed successfully!');
    
    if (isDryRun) {
      console.log('\n💡 This was a dry run. Run without --dry-run to apply changes.');
    }
    
  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    throw error;
  } finally {
    await mongoose.disconnect();
    console.log('✅ Disconnected from MongoDB');
  }
}

// Run migration
migrate()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
