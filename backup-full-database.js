/**
 * FULL Database Backup
 * Backs up ALL collections with ALL data
 */

require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

async function backupFullDatabase() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/LibreChat', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to MongoDB\n');

    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();

    // Create backup directory
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.join(__dirname, 'database-backups', `full-backup-${timestamp}`);
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const backup = {
      metadata: {
        backupDate: new Date().toISOString(),
        databaseName: 'LibreChat',
        totalCollections: collections.length,
        mongoVersion: (await db.admin().serverInfo()).version,
      },
      collections: {},
    };

    console.log('📦 Backing up collections...\n');

    let totalDocuments = 0;

    for (const collectionInfo of collections) {
      const collName = collectionInfo.name;
      const collection = db.collection(collName);

      // Get all documents
      const documents = await collection.find({}).toArray();
      
      // Get indexes
      const indexes = await collection.indexes();

      // Get collection stats
      const stats = await db.command({ collStats: collName });

      backup.collections[collName] = {
        documents: documents,
        indexes: indexes,
        count: documents.length,
        stats: {
          size: stats.size,
          storageSize: stats.storageSize,
          avgObjSize: stats.avgObjSize,
        },
      };

      totalDocuments += documents.length;
      
      console.log(`  ✅ ${collName}: ${documents.length} documents`);

      // Save each collection to separate file (easier to restore selectively)
      const collectionFile = path.join(backupDir, `${collName}.json`);
      fs.writeFileSync(
        collectionFile,
        JSON.stringify(backup.collections[collName], null, 2)
      );
    }

    // Save main backup file
    const mainBackupFile = path.join(backupDir, 'FULL_BACKUP.json');
    fs.writeFileSync(mainBackupFile, JSON.stringify(backup, null, 2));

    // Create restore instructions
    const restoreInstructions = `
# DATABASE RESTORE INSTRUCTIONS
# Generated: ${new Date().toISOString()}

## Backup Location
${backupDir}

## Restore Commands

### Full Restore (All Collections):
node restore-full-database.js "${backupDir}"

### Selective Restore (One Collection):
node restore-full-database.js "${backupDir}" --collection=users

### Available Collections:
${Object.keys(backup.collections).map(c => `- ${c} (${backup.collections[c].count} documents)`).join('\n')}

## Backup Statistics
- Total Collections: ${collections.length}
- Total Documents: ${totalDocuments}
- Backup Size: ${(fs.statSync(mainBackupFile).size / 1024 / 1024).toFixed(2)} MB
- Database: LibreChat
- MongoDB Version: ${backup.metadata.mongoVersion}
`;

    fs.writeFileSync(
      path.join(backupDir, 'RESTORE_INSTRUCTIONS.txt'),
      restoreInstructions
    );

    console.log('\n═══════════════════════════════════════════════');
    console.log('🎉 BACKUP COMPLETE!');
    console.log('═══════════════════════════════════════════════\n');
    console.log('📊 Summary:');
    console.log(`  Collections: ${collections.length}`);
    console.log(`  Documents:   ${totalDocuments}`);
    console.log(`  Location:    ${backupDir}`);
    console.log(`  Size:        ${(fs.statSync(mainBackupFile).size / 1024 / 1024).toFixed(2)} MB\n`);
    console.log('📂 Files created:');
    console.log(`  - FULL_BACKUP.json (complete backup)`);
    console.log(`  - RESTORE_INSTRUCTIONS.txt`);
    Object.keys(backup.collections).forEach(c => {
      console.log(`  - ${c}.json (${backup.collections[c].count} docs)`);
    });
    console.log('\n🔄 To restore:');
    console.log(`  node restore-full-database.js "${backupDir}"`);
    console.log('═══════════════════════════════════════════════\n');

    return backupDir;

  } catch (error) {
    console.error('❌ Backup failed:', error);
    throw error;
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Disconnected from MongoDB');
  }
}

// Run backup
backupFullDatabase()
  .then((backupDir) => {
    console.log(`✅ Backup saved to: ${backupDir}`);
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Error:', error);
    process.exit(1);
  });
