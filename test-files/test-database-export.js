const axios = require('axios');

// Configuration
const BASE_URL = 'http://localhost:3080';
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'your_admin_token_here';

// Test data
const testData = {
  adminCredentials: {
    email: 'elena.rodriguez@extensionlabs.edu',
    password: 'Admin123!'
  },
  exportConfigs: [
    {
      name: 'Full Users Export',
      tables: ['users'],
      format: 'csv',
      fields: ['_id', 'username', 'email', 'role', 'createdAt'],
      limit: 100
    },
    {
      name: 'University Data Export',
      tables: ['universityusages', 'universityquotas', 'departments'],
      format: 'json',
      sanitize: true,
      limit: 1000
    },
    {
      name: 'Complete Database Export',
      tables: [],
      format: 'json',
      sanitize: true,
      limit: 5000
    }
  ]
};

// Test functions
async function testAPI() {
  console.log('🚀 Testing Database Export API\n');

  // Test 1: Get all tables
  console.log('📋 Test 1: Getting all database tables...');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/export/database/tables`, {
      headers: {
        'Authorization': `Bearer ${ADMIN_TOKEN}`
      }
    });

    console.log('✅ Tables retrieved successfully');
    console.log(`   Total tables: ${response.data.tables.length}`);
    console.log(`   Tables: ${response.data.tables.map(t => t.name).join(', ')}\n`);
  } catch (error) {
    console.error('❌ Failed to get tables:', error.response?.data || error.message);
    return;
  }

  // Test 2: Get database stats
  console.log('📊 Test 2: Getting database statistics...');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/export/database/stats`, {
      headers: {
        'Authorization': `Bearer ${ADMIN_TOKEN}`
      }
    });

    console.log('✅ Database stats retrieved successfully');
    console.log(`   Database: ${response.data.database.name}`);
    console.log(`   Total collections: ${response.data.database.totalCollections}`);
    console.log(`   Total size: ${(response.data.database.totalSize / 1024 / 1024).toFixed(2)} MB\n`);
  } catch (error) {
    console.error('❌ Failed to get database stats:', error.response?.data || error.message);
  }

  // Test 3: Get schema for users table
  console.log('🔍 Test 3: Getting schema for users table...');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/export/database/schema/users`, {
      headers: {
        'Authorization': `Bearer ${ADMIN_TOKEN}`
      }
    });

    console.log('✅ Schema retrieved successfully');
    console.log(`   Table: ${response.data.tableName}`);
    console.log(`   Fields: ${response.data.fields.length}`);
    console.log(`   Sample fields: ${response.data.fields.slice(0, 5).map(f => f.name).join(', ')}\n`);
  } catch (error) {
    console.error('❌ Failed to get schema:', error.response?.data || error.message);
  }

  // Test 4: Export single table (CSV)
  console.log('📤 Test 4: Exporting users table as CSV...');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/export/database/table/users`, {
      headers: {
        'Authorization': `Bearer ${ADMIN_TOKEN}`
      },
      params: {
        format: 'csv',
        fields: '_id,username,email,role,createdAt',
        limit: 10,
        sanitize: true
      }
    });

    console.log('✅ CSV export successful');
    console.log(`   Content-Type: ${response.headers['content-type']}`);
    console.log(`   Content-Disposition: ${response.headers['content-disposition']}`);
    console.log(`   Data length: ${response.data.length} characters\n`);
  } catch (error) {
    console.error('❌ Failed to export CSV:', error.response?.data || error.message);
  }

  // Test 5: Export single table (JSON)
  console.log('📄 Test 5: Exporting users table as JSON...');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/export/database/table/universityusages`, {
      headers: {
        'Authorization': `Bearer ${ADMIN_TOKEN}`
      },
      params: {
        format: 'json',
        limit: 5,
        sanitize: true
      }
    });

    const data = Array.isArray(response.data) ? response.data : JSON.parse(response.data);
    console.log('✅ JSON export successful');
    console.log(`   Records: ${data.length}`);
    if (data.length > 0) {
      console.log(`   Sample record keys: ${Object.keys(data[0]).slice(0, 5).join(', ')}`);
    }
    console.log('');
  } catch (error) {
    console.error('❌ Failed to export JSON:', error.response?.data || error.message);
  }

  // Test 6: Multi-table export
  console.log('📦 Test 6: Multi-table export...');
  try {
    const response = await axios.post(`${BASE_URL}/api/university/export/database/export`, {
      tables: ['users', 'conversations', 'messages'],
      format: 'json',
      sanitize: true,
      limit: 10
    }, {
      headers: {
        'Authorization': `Bearer ${ADMIN_TOKEN}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('✅ Multi-table export successful');
    console.log(`   Total records: ${response.data.totalRecords}`);
    console.log(`   Tables exported: ${Object.keys(response.data.tables).length}`);
    Object.entries(response.data.tables).forEach(([table, info]) => {
      if (info.error) {
        console.log(`   ❌ ${table}: ${info.error}`);
      } else {
        console.log(`   ✅ ${table}: ${info.count} records`);
      }
    });
    console.log('');
  } catch (error) {
    console.error('❌ Failed multi-table export:', error.response?.data || error.message);
  }

  console.log('🎉 Database Export API Testing Complete!');
  console.log('\n📚 API Endpoints Available:');
  console.log('   GET  /api/university/export/database/tables - List all tables');
  console.log('   GET  /api/university/export/database/stats - Database statistics');
  console.log('   GET  /api/university/export/database/schema/:table - Table schema');
  console.log('   GET  /api/university/export/database/table/:table - Export single table');
  console.log('   POST /api/university/export/database/export - Export multiple tables');
}

// Run tests
if (require.main === module) {
  testAPI().catch(console.error);
}

module.exports = { testAPI, testData };