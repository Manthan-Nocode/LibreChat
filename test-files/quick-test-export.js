const https = require('https');
const http = require('http');
const fs = require('fs');

// Test configuration
const BASE_URL = 'http://localhost:3080';
const ADMIN_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4YTlhNWY5NzVjMTc0ZDNhM2Q0YzMyMCIsInVzZXJuYW1lIjoiZWxlbmEucm9kcmlndWV6IiwicHJvdmlkZXIiOiJsb2NhbCIsImVtYWlsIjoiZWxlbmEucm9kcmlndWV6QGV4dGVuc2lvbmxhYnMuZWR1Iiwicm9sZSI6IlNVUEVSX0FETUlOIiwiaWF0IjoxNzU3NTM2MTE5LCJleHAiOjE3NTc1MzcwMTl9.qOh3Pk0QyfNuwtOLV0GrqVdc68x3_o5QXGTE9_swrhQ';

function makeRequest(path, method = 'GET', data = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const isHttps = url.protocol === 'https:';
    const lib = isHttps ? https : http;

    const options = {
      hostname: url.hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Authorization': `Bearer ${ADMIN_TOKEN}`,
        'Content-Type': 'application/json'
      }
    };

    const req = lib.request(options, (res) => {
      let responseData = '';

      res.on('data', (chunk) => {
        responseData += chunk;
      });

      res.on('end', () => {
        try {
          const parsed = JSON.parse(responseData);
          resolve({
            status: res.statusCode,
            data: parsed,
            headers: res.headers
          });
        } catch (error) {
          resolve({
            status: res.statusCode,
            data: responseData,
            headers: res.headers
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

async function runTests() {
  console.log('🚀 Testing Database Export API (Simple Test)\n');

  const tests = [
    {
      name: 'Get all tables',
      method: 'GET',
      path: '/api/university/export/database/tables'
    },
    {
      name: 'Get database stats',
      method: 'GET',
      path: '/api/university/export/database/stats'
    },
    {
      name: 'Get users schema',
      method: 'GET',
      path: '/api/university/export/database/schema/users'
    },
    {
      name: 'Export users CSV',
      method: 'GET',
      path: '/api/university/export/database/table/users?format=csv&fields=_id,username,email,role&limit=5&sanitize=true'
    },
    {
      name: 'Export users JSON',
      method: 'GET',
      path: '/api/university/export/database/table/users?format=json&limit=3&sanitize=true'
    }
  ];

  for (const test of tests) {
    console.log(`📋 Test: ${test.name}`);
    try {
      const response = await makeRequest(test.path, test.method);

      if (response.status === 200) {
        console.log('✅ SUCCESS');
        if (typeof response.data === 'object') {
          if (response.data.success) {
            if (response.data.tables) {
              console.log(`   Tables: ${response.data.tables.length}`);
            }
            if (response.data.totalRecords !== undefined) {
              console.log(`   Records: ${response.data.totalRecords}`);
            }
            if (response.data.count !== undefined) {
              console.log(`   Count: ${response.data.count}`);
            }
          }
        } else {
          console.log(`   Data length: ${response.data.length} chars`);
        }
      } else {
        console.log(`❌ FAILED: Status ${response.status}`);
        console.log(`   Error: ${response.data}`);
      }
    } catch (error) {
      console.log(`❌ ERROR: ${error.message}`);
    }
    console.log('');
  }

  // Test POST endpoint
  console.log('📋 Test: Multi-table export');
  try {
    const response = await makeRequest(
      '/api/university/export/database/export',
      'POST',
      {
        tables: ['users'],
        format: 'json',
        sanitize: true,
        limit: 5
      }
    );

    if (response.status === 200 && response.data.success) {
      console.log('✅ SUCCESS');
      console.log(`   Total records: ${response.data.totalRecords}`);
      console.log(`   Tables: ${Object.keys(response.data.tables).length}`);
    } else {
      console.log(`❌ FAILED: Status ${response.status}`);
      console.log(`   Error: ${response.data}`);
    }
  } catch (error) {
    console.log(`❌ ERROR: ${error.message}`);
  }
  console.log('');

  console.log('🎉 Tests Complete!');
  console.log('\n📚 Available Endpoints:');
  console.log('   GET  /api/university/export/database/tables');
  console.log('   GET  /api/university/export/database/stats');
  console.log('   GET  /api/university/export/database/schema/:table');
  console.log('   GET  /api/university/export/database/table/:table');
  console.log('   POST /api/university/export/database/export');
}

// Run if called directly
if (require.main === module) {
  runTests().catch(console.error);
}

module.exports = { runTests };