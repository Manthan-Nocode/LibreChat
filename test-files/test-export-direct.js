const http = require('http');

// Test routes without authentication first to see if they exist
function testRoute(routePath) {
  return new Promise((resolve) => {
    const options = {
      hostname: 'localhost',
      port: 3080,
      path: routePath,
      method: 'GET',
      headers: {
        'User-Agent': 'RouteTest/1.0'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          data: data.substring(0, 500), // Limit response size
          headers: res.headers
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

async function testRouteExistence() {
  console.log('🔍 Testing if export routes exist (without auth)\n');

  const routes = [
    '/api/university/export/tables',
    '/api/university/export/stats',
    '/api/university/export/schema/users',
    '/api/university/export/table/users',
    '/api/university/health',
    '/api/university/test'
  ];

  for (const route of routes) {
    console.log(`Testing: ${route}`);
    try {
      const result = await testRoute(route);
      console.log(`Status: ${result.status}`);

      if (result.status === 401) {
        console.log('✅ Route exists but requires authentication');
      } else if (result.status === 404) {
        console.log('❌ Route not found (404)');
      } else if (result.status === 200) {
        console.log('✅ Route accessible without auth');
        try {
          const parsed = JSON.parse(result.data);
          if (parsed.success) {
            console.log(`   Message: ${parsed.message}`);
          }
        } catch (e) {
          console.log(`   Raw response: ${result.data.substring(0, 100)}...`);
        }
      } else {
        console.log(`   Unexpected status: ${result.status}`);
        console.log(`   Response: ${result.data.substring(0, 100)}...`);
      }
    } catch (error) {
      console.log(`❌ Error: ${error.message}`);
    }
    console.log('');
  }

  console.log('📊 Route Test Summary:');
  console.log('- 401 = Route exists, requires auth ✅');
  console.log('- 404 = Route does not exist ❌');
  console.log('- 200 = Route accessible without auth ⚠️');
}

// Alternative: Test with different authentication methods
async function testWithDifferentAuth() {
  console.log('\n🔑 Testing with different authentication methods\n');

  const tests = [
    {
      name: 'No auth',
      headers: {}
    },
    {
      name: 'Basic Auth',
      headers: {
        'Authorization': 'Basic dGVzdDpwYXNzd29yZA==' // test:password in base64
      }
    },
    {
      name: 'Bearer Token (Your token)',
      headers: {
        'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4YTlhNWY5NzVjMTc0ZDNhM2Q0YzMyMCIsInVzZXJuYW1lIjoiZWxlbmEucm9kcmlndWV6IiwicHJvdmlkZXIiOiJsb2NhbCIsImVtYWlsIjoiZWxlbmEucm9kcmlndWV6QGV4dGVuc2lvbmxhYnMuZWR1Iiwicm9sZSI6IlNVUEVSX0FETUlOIiwiaWF0IjoxNzU3NTM2MTE5LCJleHAiOjE3NTc1MzcwMTl9.qOh3Pk0QyfNuwtOLV0GrqVdc68x3_o5QXGTE9_swrhQ'
      }
    }
  ];

  const testRoute = '/api/university/health';

  for (const test of tests) {
    console.log(`Testing ${test.name} for ${testRoute}`);
    try {
      const result = await makeRequestWithHeaders(testRoute, test.headers);
      console.log(`Status: ${result.status}`);
      if (result.status === 200) {
        console.log('✅ Success!');
      } else if (result.status === 401) {
        console.log('❌ Unauthorized');
      } else {
        console.log(`❌ Other error: ${result.status}`);
      }
    } catch (error) {
      console.log(`❌ Error: ${error.message}`);
    }
    console.log('');
  }
}

function makeRequestWithHeaders(path, headers = {}) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3080,
      path: path,
      method: 'GET',
      headers: {
        'User-Agent': 'AuthTest/1.0',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          data: data,
          headers: res.headers
        });
      });
    });

    req.on('error', reject);
    req.end();
  });
}

// Run tests
if (require.main === module) {
  testRouteExistence()
    .then(() => testWithDifferentAuth())
    .catch(console.error);
}

module.exports = { testRouteExistence, testWithDifferentAuth };