const http = require('http');
const fs = require('fs');

// Your user ID from the token
const USER_ID = '68a9a5f975c174d3a3d4c320';
const ADMIN_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4YTlhNWY5NzVjMTc0ZDNhM2Q0YzMyMCIsInVzZXJuYW1lIjoiZWxlbmEucm9kcmlndWV6IiwicHJvdmlkZXIiOiJsb2NhbCIsImVtYWlsIjoiZWxlbmEucm9kcmlndWV6QGV4dGVuc2lvbmxhYnMuZWR1Iiwicm9sZSI6IlNVUEVSX0FETUlOIiwiaWF0IjoxNzU3NTM2MTE5LCJleHAiOjE3NTc1MzcwMTl9.qOh3Pk0QyfNuwtOLV0GrqVdc68x3_o5QXGTE9_swrhQ';

function makeRequest(path, method = 'GET', data = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, 'http://localhost:3080');

    const options = {
      hostname: 'localhost',
      port: 3080,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Authorization': `Bearer ${ADMIN_TOKEN}`,
        'Content-Type': 'application/json',
        'User-Agent': 'DatabaseExportTest/1.0'
      }
    };

    const req = http.request(options, (res) => {
      let responseData = '';

      res.on('data', (chunk) => {
        responseData += chunk;
      });

      res.on('end', () => {
        try {
          if (res.headers['content-type']?.includes('application/json')) {
            const parsed = JSON.parse(responseData);
            resolve({
              status: res.statusCode,
              data: parsed,
              headers: res.headers
            });
          } else {
            resolve({
              status: res.statusCode,
              data: responseData,
              headers: res.headers,
              isBinary: true
            });
          }
        } catch (error) {
          resolve({
            status: res.statusCode,
            data: responseData,
            headers: res.headers,
            parseError: error.message
          });
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    if (data && method !== 'GET') {
      req.write(JSON.stringify(data));
    }

    req.end();
  });
}

async function testWithYourUserID() {
  console.log('🚀 Testing Database Export API with Your User ID');
  console.log(`User ID: ${USER_ID}\n`);

  // Test 1: Basic university route access
  console.log('📋 Test 1: Testing basic university route access...');
  try {
    const response = await makeRequest('/api/university/health');
    console.log(`Status: ${response.status}`);
    if (response.status === 200) {
      console.log('✅ University routes accessible');
    } else {
      console.log('❌ University routes not accessible');
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
  }
  console.log('');

  // Test 2: Get all database tables
  console.log('📋 Test 2: Getting all database tables...');
  try {
    const response = await makeRequest('/api/university/export/database/tables');
    console.log(`Status: ${response.status}`);

    if (response.status === 200) {
      console.log('✅ Tables retrieved successfully');
      console.log(`   Total tables: ${response.data.tables?.length || 0}`);
      if (response.data.tables) {
        console.log('   Available tables:');
        response.data.tables.slice(0, 10).forEach(table => {
          console.log(`     - ${table.name} (${table.type})`);
        });
        if (response.data.tables.length > 10) {
          console.log(`     ... and ${response.data.tables.length - 10} more`);
        }
      }
    } else {
      console.log(`❌ Failed: ${response.data.message || 'Unknown error'}`);
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
  }
  console.log('');

  // Test 3: Get database statistics
  console.log('📊 Test 3: Getting database statistics...');
  try {
    const response = await makeRequest('/api/university/export/database/stats');
    console.log(`Status: ${response.status}`);

    if (response.status === 200) {
      console.log('✅ Database stats retrieved successfully');
      if (response.data.database) {
        console.log(`   Database: ${response.data.database.name}`);
        console.log(`   Total collections: ${response.data.database.totalCollections}`);
        console.log(`   Total size: ${((response.data.database.totalSize || 0) / 1024 / 1024).toFixed(2)} MB`);
      }

      if (response.data.collections) {
        console.log('   Collection breakdown:');
        Object.entries(response.data.collections).forEach(([name, stats]) => {
          if (!stats.error) {
            console.log(`     ${name}: ${stats.count} records (${(stats.size / 1024).toFixed(2)} KB)`);
          }
        });
      }
    } else {
      console.log(`❌ Failed: ${response.data.message || 'Unknown error'}`);
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
  }
  console.log('');

  // Test 4: Get schema for users table
  console.log('🔍 Test 4: Getting schema for users table...');
  try {
    const response = await makeRequest('/api/university/export/database/schema/users');
    console.log(`Status: ${response.status}`);

    if (response.status === 200) {
      console.log('✅ Schema retrieved successfully');
      console.log(`   Table: ${response.data.tableName}`);
      console.log(`   Records: ${response.data.count}`);
      console.log(`   Fields: ${response.data.fields?.length || 0}`);

      if (response.data.fields) {
        console.log('   Sample fields:');
        response.data.fields.slice(0, 8).forEach(field => {
          console.log(`     ${field.name} (${field.type})`);
        });
      }
    } else {
      console.log(`❌ Failed: ${response.data.message || 'Unknown error'}`);
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
  }
  console.log('');

  // Test 5: Export users table as JSON (small sample)
  console.log('📄 Test 5: Exporting users table as JSON (sample)...');
  try {
    const response = await makeRequest('/api/university/export/database/table/users?format=json&limit=3&sanitize=true');
    console.log(`Status: ${response.status}`);

    if (response.status === 200) {
      console.log('✅ JSON export successful');
      if (Array.isArray(response.data)) {
        console.log(`   Records: ${response.data.length}`);
        if (response.data.length > 0) {
          console.log('   Sample record keys:');
          console.log(`     ${Object.keys(response.data[0]).slice(0, 8).join(', ')}`);
        }
      }
    } else {
      console.log(`❌ Failed: ${response.data.message || 'Unknown error'}`);
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
  }
  console.log('');

  // Test 6: Export university usage data
  console.log('📈 Test 6: Exporting university usage data...');
  try {
    const response = await makeRequest('/api/university/export/database/table/universityusages?format=json&limit=5&sanitize=true');
    console.log(`Status: ${response.status}`);

    if (response.status === 200) {
      console.log('✅ University usage data exported successfully');
      if (Array.isArray(response.data)) {
        console.log(`   Records: ${response.data.length}`);
        if (response.data.length > 0) {
          console.log('   Sample fields:');
          console.log(`     ${Object.keys(response.data[0]).slice(0, 8).join(', ')}`);
        }
      }
    } else if (response.status === 404) {
      console.log('ℹ️  University usage table not found (this is normal if no usage data exists)');
    } else {
      console.log(`❌ Failed: ${response.data.message || 'Unknown error'}`);
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
  }
  console.log('');

  // Test 7: Multi-table export
  console.log('📦 Test 7: Multi-table export...');
  try {
    const response = await makeRequest('/api/university/export/database/export', 'POST', {
      tables: ['users'],
      format: 'json',
      sanitize: true,
      limit: 5
    });
    console.log(`Status: ${response.status}`);

    if (response.status === 200) {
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
    } else {
      console.log(`❌ Failed: ${response.data.message || 'Unknown error'}`);
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
  }
  console.log('');

  // Test 8: Try CSV export
  console.log('📊 Test 8: Exporting users table as CSV...');
  try {
    const response = await makeRequest('/api/university/export/database/table/users?format=csv&fields=_id,username,email,role,createdAt&limit=3&sanitize=true');
    console.log(`Status: ${response.status}`);

    if (response.status === 200) {
      console.log('✅ CSV export successful');
      console.log(`   Content-Type: ${response.headers['content-type']}`);
      console.log(`   Data length: ${response.data.length} characters`);

      // Save to file
      fs.writeFileSync('users_export_test.csv', response.data);
      console.log('   💾 Saved as: users_export_test.csv');
    } else {
      console.log(`❌ Failed: ${response.data.message || 'Unknown error'}`);
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
  }
  console.log('');

  console.log('🎉 Database Export API Testing Complete with Your User ID!');
  console.log('\n📚 Available Endpoints:');
  console.log('   GET  /api/university/export/database/tables - List all tables');
  console.log('   GET  /api/university/export/database/stats - Database statistics');
  console.log('   GET  /api/university/export/database/schema/:table - Table schema');
  console.log('   GET  /api/university/export/database/table/:table - Export single table');
  console.log('   POST /api/university/export/database/export - Export multiple tables');

  console.log('\n🔧 Export Examples:');
  console.log('   Export all users: GET /api/university/export/database/table/users?format=csv');
  console.log('   Export with filters: GET /api/university/export/database/table/users?format=csv&fields=username,email&limit=100');
  console.log('   Export JSON: GET /api/university/export/database/table/users?format=json');
}

// Run tests
if (require.main === module) {
  testWithYourUserID().catch(console.error);
}

module.exports = { testWithYourUserID };