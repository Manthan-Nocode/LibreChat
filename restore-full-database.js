/**
 * FULL Database Restore
 * Restores complete database from backup
 */

require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

async function restoreFullDatabase(backupDir, options = {}) {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/LibreChat', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to MongoDB\n');

    const db = mongoose.connection.db;

    // Check if backup exists
    if (!fs.existsSync(backupDir)) {
      throw new Error(`Backup directory not found: ${backupDir}`);
    }

    const mainBackupFile = path.join(backupDir, 'FULL_BACKUP.json');
    if (!fs.existsSync(mainBackupFile)) {
      throw new Error(`Backup file not found: ${mainBackupFile}`);
    }

    // Load backup
    console.log('📂 Loading backup...');
    const backup = JSON.parse(fs.readFileSync(mainBackupFile, 'utf8'));
    console.log(`  Backup Date: ${backup.metadata.backupDate}`);
    console.log(`  Collections: ${backup.metadata.totalCollections}\n`);

    // Safety check
    if (!options.skipConfirm && !process.argv.includes('--confirm')) {
      console.log('⚠️  WARNING: This will REPLACE all data in the database!');
      console.log('Run with --confirm flag if you are sure:');
      console.log(`node restore-full-database.js "${backupDir}" --confirm\n`);
      process.exit(0);
    }

    // Selective restore (single collection)
    const singleCollection = process.argv.find(arg => arg.startsWith('--collection='))?.split('=')[1];

    if (singleCollection) {
      console.log(`🔄 Restoring single collection: ${singleCollection}\n`);
      await restoreCollection(db, backup.collections[singleCollection], singleCollection);
    } else {
      // Full restore (all collections)
      console.log('🔄 Restoring all collections...\n');

      let restoredCount = 0;
      let totalDocuments = 0;

      for (const [collName, collData] of Object.entries(backup.collections)) {
        await restoreCollection(db, collData, collName);
        restoredCount++;
        totalDocuments += collData.count;
      }

      console.log('\n═══════════════════════════════════════════════');
      console.log('🎉 RESTORE COMPLETE!');
      console.log('═══════════════════════════════════════════════\n');
      console.log('📊 Summary:');
      console.log(`  Collections: ${restoredCount}`);
      console.log(`  Documents:   ${totalDocuments}`);
      console.log(`  Source:      ${backupDir}`);
      console.log('═══════════════════════════════════════════════\n');
    }

  } catch (error) {
    console.error('❌ Restore failed:', error);
    throw error;
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Disconnected from MongoDB');
  }
}

/**
 * Convert string ObjectIds and date strings back to proper types
 */
function convertObjectIds(doc) {
  if (!doc || typeof doc !== 'object') {
    return doc;
  }

  const ObjectId = mongoose.Types.ObjectId;

  // Helper to check if string is a valid ObjectId
  const isValidObjectId = (str) => {
    return typeof str === 'string' && str.length === 24 && /^[0-9a-fA-F]{24}$/.test(str);
  };

  // Helper to check if string is a valid ISO date
  const isValidDate = (str) => {
    if (typeof str !== 'string') return false;
    const date = new Date(str);
    return date instanceof Date && !isNaN(date) && str.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  };

  // Recursively process the document
  if (Array.isArray(doc)) {
    return doc.map(item => convertObjectIds(item));
  }

  const converted = {};
  for (const [key, value] of Object.entries(doc)) {
    // Convert _id and any field ending with 'Id' or '_id' if it looks like an ObjectId
    if ((key === '_id' || key.endsWith('Id') || key.endsWith('_id')) && isValidObjectId(value)) {
      converted[key] = new ObjectId(value);
    }
    // Convert date fields (createdAt, updatedAt, expiresAt, etc.)
    else if ((key.includes('At') || key.includes('Date') || key.includes('Time')) && isValidDate(value)) {
      converted[key] = new Date(value);
    }
    else if (value && typeof value === 'object') {
      converted[key] = convertObjectIds(value);
    } else {
      converted[key] = value;
    }
  }
  return converted;
}

async function restoreCollection(db, collData, collName) {
  const collection = db.collection(collName);

  // Drop existing collection
  try {
    await collection.drop();
    console.log(`  🗑️  Dropped existing: ${collName}`);
  } catch (error) {
    // Collection might not exist, that's okay
    console.log(`  ℹ️  Collection didn't exist: ${collName}`);
  }

  // Restore documents
  if (collData.documents && collData.documents.length > 0) {
    // Convert string ObjectIds back to proper ObjectIds
    const documentsWithObjectIds = collData.documents.map(doc => convertObjectIds(doc));
    await collection.insertMany(documentsWithObjectIds);
    console.log(`  ✅ Restored ${collData.documents.length} documents to: ${collName}`);
  } else {
    console.log(`  ℹ️  No documents to restore: ${collName}`);
  }

  // Restore indexes (except _id which is auto-created)
  const indexesToCreate = collData.indexes.filter(idx => idx.name !== '_id_');
  if (indexesToCreate.length > 0) {
    for (const index of indexesToCreate) {
      const keys = index.key;
      const options = {
        name: index.name,
        unique: index.unique || false,
        sparse: index.sparse || false,
      };
      try {
        await collection.createIndex(keys, options);
        console.log(`  📑 Created index: ${index.name}`);
      } catch (error) {
        console.log(`  ⚠️  Index already exists: ${index.name}`);
      }
    }
  }
}

// Parse arguments
const backupDir = process.argv[2];

if (!backupDir) {
  console.log('\n❌ Usage:');
  console.log('  Full restore:');
  console.log('    node restore-full-database.js <backup-dir> --confirm\n');
  console.log('  Single collection:');
  console.log('    node restore-full-database.js <backup-dir> --collection=users --confirm\n');
  console.log('  Example:');
  console.log('    node restore-full-database.js "./database-backups/full-backup-2025-10-27" --confirm\n');
  process.exit(1);
}

// Run restore
restoreFullDatabase(backupDir)
  .then(() => {
    console.log('✅ Database restored successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Error:', error);
    process.exit(1);
  });
