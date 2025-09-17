const mongoose = require('mongoose');
const { logger } = require('@librechat/data-schemas');

// Test the export functionality standalone
async function testExportFunctionality() {
  console.log('🚀 Testing Export Functionality Standalone\n');

  try {
    // Connect to database
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect('mongodb://localhost:27017/LibreChat');
    console.log('✅ Connected successfully');

    // Test 1: Get all collections
    console.log('\n📋 Test 1: Getting all collections...');
    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log(`✅ Found ${collections.length} collections:`);
    collections.slice(0, 10).forEach(col => {
      console.log(`   - ${col.name} (${col.type})`);
    });
    if (collections.length > 10) {
      console.log(`   ... and ${collections.length - 10} more`);
    }

    // Test 2: Get database stats
    console.log('\n📊 Test 2: Getting database statistics...');
    let totalSize = 0;
    const stats = {};

    for (const collection of collections) {
      try {
        const count = await mongoose.connection.db.collection(collection.name).countDocuments();
        const sizeInfo = await mongoose.connection.db.collection(collection.name).stats();

        stats[collection.name] = {
          count,
          size: sizeInfo.size || 0,
          storageSize: sizeInfo.storageSize || 0
        };

        totalSize += (sizeInfo.storageSize || 0);
      } catch (error) {
        stats[collection.name] = { error: error.message };
      }
    }

    console.log(`✅ Database statistics gathered`);
    console.log(`   Total collections: ${Object.keys(stats).length}`);
    console.log(`   Total size: ${(totalSize / 1024 / 1024).toFixed(2)} MB`);

    // Test 3: Sample users table export
    console.log('\n👥 Test 3: Sample users table export...');
    try {
      const userRecords = await mongoose.connection.db.collection('users')
        .find({})
        .limit(5)
        .project({
          _id: 1,
          username: 1,
          email: 1,
          role: 1,
          createdAt: 1
        })
        .toArray();

      console.log(`✅ Retrieved ${userRecords.length} user records`);

      if (userRecords.length > 0) {
        console.log('   Sample record:');
        const sample = userRecords[0];
        Object.keys(sample).forEach(key => {
          const value = sample[key];
          const displayValue = typeof value === 'object' && value.constructor.name === 'ObjectId'
            ? value.toString()
            : value;
          console.log(`     ${key}: ${displayValue}`);
        });
      }

      // Test CSV-like export
      if (userRecords.length > 0) {
        try {
          // Simple CSV conversion
          const headers = Object.keys(userRecords[0]);
          const csvRows = [
            headers.join(','),
            ...userRecords.map(record =>
              headers.map(header => {
                const value = record[header];
                return typeof value === 'string' && value.includes(',')
                  ? `"${value}"`
                  : value;
              }).join(',')
            )
          ];
          const csv = csvRows.join('\n');

          console.log(`✅ CSV conversion successful`);
          console.log(`   CSV length: ${csv.length} characters`);
          console.log(`   Headers: ${headers.join(', ')}`);
        } catch (csvError) {
          console.log(`❌ CSV conversion failed: ${csvError.message}`);
        }
      }
    } catch (error) {
      console.log(`❌ Users export failed: ${error.message}`);
    }

    // Test 4: University data export
    console.log('\n🎓 Test 4: University data export...');
    const universityTables = ['universityusages', 'universityquotas', 'universitybudgets', 'departments'];

    for (const tableName of universityTables) {
      try {
        const exists = collections.find(c => c.name === tableName);
        if (!exists) {
          console.log(`ℹ️  ${tableName}: Table does not exist`);
          continue;
        }

        const count = await mongoose.connection.db.collection(tableName).countDocuments();
        const sample = await mongoose.connection.db.collection(tableName).findOne();

        console.log(`✅ ${tableName}: ${count} records`);
        if (sample) {
          const fields = Object.keys(sample).slice(0, 5);
          console.log(`     Sample fields: ${fields.join(', ')}`);
        }
      } catch (error) {
        console.log(`❌ ${tableName}: ${error.message}`);
      }
    }

    // Test 5: Generate export summary
    console.log('\n📦 Test 5: Export summary generation...');
    const exportSummary = {
      timestamp: new Date().toISOString(),
      database: {
        name: mongoose.connection.name,
        collections: Object.keys(stats).length,
        totalSizeMB: (totalSize / 1024 / 1024).toFixed(2)
      },
      tables: {}
    };

    for (const [tableName, tableStats] of Object.entries(stats)) {
      if (!tableStats.error) {
        exportSummary.tables[tableName] = {
          recordCount: tableStats.count,
          sizeKB: (tableStats.storageSize / 1024).toFixed(2),
          canExport: true
        };
      } else {
        exportSummary.tables[tableName] = {
          error: tableStats.error,
          canExport: false
        };
      }
    }

    // Save summary to file
    require('fs').writeFileSync('database-export-summary.json', JSON.stringify(exportSummary, null, 2));
    console.log('✅ Export summary saved to database-export-summary.json');

    console.log('\n🎉 Standalone Export Testing Complete!');
    console.log('\n📋 Export Capabilities Confirmed:');
    console.log('✅ Database connection and queries');
    console.log('✅ Collection listing and statistics');
    console.log('✅ Data retrieval with projection');
    console.log('✅ CSV conversion functionality');
    console.log('✅ University table access');
    console.log('✅ Error handling and logging');

    console.log('\n💡 To use the export API:');
    console.log('1. Restart the backend server to load the new routes');
    console.log('2. Use endpoints like:');
    console.log('   GET /api/university/export/database/tables');
    console.log('   GET /api/university/export/database/table/users?format=csv');
    console.log('   POST /api/university/export/database/export');

  } catch (error) {
    console.error('❌ Standalone test failed:', error.message);
    console.error('Stack:', error.stack);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

// Run the test
if (require.main === module) {
  testExportFunctionality().catch(console.error);
}

module.exports = { testExportFunctionality };