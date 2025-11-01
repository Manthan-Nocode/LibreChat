/**
 * Database Schema Export
 * Exports only the structure/indexes (no data)
 */

require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');

// Import all models (this creates indexes)
require('./api/models/User');
require('./api/models/company/Company');
require('./api/models/company/CompanyBudget');
require('./api/models/company/CompanyQuota');
require('./api/models/company/CompanyUsage');
require('./api/models/company/CompanyAudit');

async function exportDatabaseStructure() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/LibreChat', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected\n');

    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();

    const structure = {
      database: 'LibreChat',
      collections: [],
      exportDate: new Date().toISOString(),
    };

    console.log('📋 Exporting collection structures...\n');

    for (const collection of collections) {
      const collName = collection.name;
      console.log(`  📦 ${collName}`);

      // Get indexes
      const indexes = await db.collection(collName).indexes();

      // Get sample document for schema
      const sample = await db.collection(collName).findOne({});

      structure.collections.push({
        name: collName,
        indexes: indexes,
        sampleSchema: sample ? Object.keys(sample) : [],
      });
    }

    // Write to file
    const filename = 'database-structure.json';
    fs.writeFileSync(filename, JSON.stringify(structure, null, 2));
    
    console.log(`\n✅ Structure exported to: ${filename}\n`);
    console.log('Collections found:');
    structure.collections.forEach(col => {
      console.log(`  - ${col.name} (${col.indexes.length} indexes)`);
    });

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.connection.close();
  }
}

exportDatabaseStructure();
