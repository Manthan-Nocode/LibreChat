const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

async function testExportEndpoint() {
  try {
    console.log('Testing analytics export endpoint...');

    // Login to get fresh token
    const loginResponse = await fetch('http://localhost:3080/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: 'manthantiwari@zohomail.in',
        password: 'Man@2023than'
      })
    });

    const loginData = await loginResponse.json();
    console.log('Login response:', loginData.success ? 'Success' : 'Failed');

    if (!loginData.token) {
      console.error('No token received');
      return;
    }

    // Test different export formats
    const testCases = [
      {
        name: 'JSON Export - All Data',
        params: '?format=json&includeDepartments=true&includeUsers=true&includeUsage=true&includeCost=true'
      },
      {
        name: 'CSV Export - Departments Only',
        params: '?format=csv&includeDepartments=true&includeUsers=false&includeUsage=false&includeCost=false'
      },
      {
        name: 'JSON Export - 7 Day Timeframe',
        params: '?format=json&timeframe=7d&includeDepartments=true&includeUsage=true'
      }
    ];

    for (const testCase of testCases) {
      console.log(`\n=== ${testCase.name} ===`);

      const exportResponse = await fetch(`http://localhost:3080/api/university/analytics/export${testCase.params}`, {
        headers: {
          'Authorization': `Bearer ${loginData.token}`
        }
      });

      console.log('Status:', exportResponse.status);
      console.log('Content-Type:', exportResponse.headers.get('content-type'));
      console.log('Content-Disposition:', exportResponse.headers.get('content-disposition'));

      if (exportResponse.ok) {
        const content = await exportResponse.text();
        console.log('Response size:', content.length, 'characters');

        // Save response to file for verification
        const extension = testCase.params.includes('format=csv') ? 'csv' : 'json';
        const filename = `export-test-${Date.now()}-${testCase.name.replace(/[^a-zA-Z0-9]/g, '-')}.${extension}`;
        const filepath = path.join(__dirname, filename);

        fs.writeFileSync(filepath, content);
        console.log('Saved to:', filename);

        // If JSON, try to parse and show structure
        if (extension === 'json') {
          try {
            const jsonData = JSON.parse(content);
            console.log('JSON Structure:');
            console.log('- Metadata:', Object.keys(jsonData.metadata || {}));
            console.log('- Summary keys:', Object.keys(jsonData.summary || {}));
            console.log('- Has departments:', !!jsonData.departments);
            console.log('- Has users:', !!jsonData.users);
            console.log('- Has usage:', !!jsonData.usage);
            console.log('- Has cost:', !!jsonData.cost);
          } catch (parseError) {
            console.log('JSON parse error:', parseError.message);
          }
        }
      } else {
        const errorData = await exportResponse.text();
        console.log('Error response:', errorData);
      }
    }

    console.log('\n=== Export endpoint testing completed ===');

  } catch (error) {
    console.error('Error:', error.message);
  }
}

testExportEndpoint();