const http = require('http');

const ADMIN_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4YTlhNWY5NzVjMTc0ZDNhM2Q0YzMyMCIsInVzZXJuYW1lIjoiZWxlbmEucm9kcmlndWV6IiwicHJvdmlkZXIiOiJsb2NhbCIsImVtYWlsIjoiZWxlbmEucm9kcmlndWV6QGV4dGVuc2lvbmxhYnMuZWR1Iiwicm9sZSI6IlNVUEVSX0FETUlOIiwiaWF0IjoxNzU3NTM2MTE5LCJleHAiOjE3NTc1MzcwMTl9.qOh3Pk0QyfNuwtOLV0GrqVdc68x3_o5QXGTE9_swrhQ';

function testPath(path) {
  return new Promise((resolve) => {
    const options = {
      hostname: 'localhost',
      port: 3080,
      path: path,
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${ADMIN_TOKEN}`,
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          data: data,
          contentType: res.headers['content-type']
        });
      });
    });

    req.on('error', (error) => {
      resolve({
        status: 'ERROR',
        data: error.message
      });
    });

    req.end();
  });
}

async function runBasicTests() {
  console.log('🔍 Testing Basic University Routes\n');

  const paths = [
    '/api/university/test',
    '/api/university/health',
    '/api/university/export/database/tables',
    '/api/university/export/stats', // Try this path
    '/api/university/export/database/stats' // Try this path
  ];

  for (const path of paths) {
    console.log(`Testing: ${path}`);
    try {
      const result = await testPath(path);

      if (result.status === 200) {
        console.log('✅ SUCCESS');
        try {
          const parsed = JSON.parse(result.data);
          if (parsed.success) {
            console.log(`   Message: ${parsed.message}`);
          }
        } catch (e) {
          console.log(`   Raw data length: ${result.data.length}`);
        }
      } else if (result.status === 404) {
        console.log('❌ 404 - Not Found');
      } else {
        console.log(`❌ Status: ${result.status}`);
        console.log(`   Data: ${result.data.substring(0, 100)}...`);
      }
    } catch (error) {
      console.log(`❌ Error: ${error.message}`);
    }
    console.log('');
  }

  console.log('🎯 Testing different export paths:');
  const exportPaths = [
    '/api/university/export/tables',
    '/api/university/export/database/tables',
    '/api/export/database/tables'
  ];

  for (const path of exportPaths) {
    console.log(`Testing: ${path}`);
    try {
      const result = await testPath(path);
      console.log(`   Status: ${result.status}`);
    } catch (error) {
      console.log(`   Error: ${error.message}`);
    }
  }
}

if (require.main === module) {
  runBasicTests().catch(console.error);
}

module.exports = { runBasicTests };