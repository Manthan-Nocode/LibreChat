const fetch = require('node-fetch');

async function testExportEndpoint() {
  try {
    // Use the fresh token we already have
    const token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4YTdiNjFkYjA3ZmU4MDM5MTQ2OWM0NyIsInVzZXJuYW1lIjoiIiwicHJvdmlkZXIiOiJsb2NhbCIsImVtYWlsIjoibWFudGhhbnRpd2FyaUB6b2hvbWFpbC5pbiIsInJvbGUiOiJTVVBFUl9BRE1JTiIsImlhdCI6MTc1NzU5MTk1MCwiZXhwIjoxNzU3NTkyODUwfQ.P4Go5MEI9IPNBOnHzRFS4Ld9CbJ1ppZAvawhB3WiKUk";

    console.log('Testing analytics export endpoint...');

    // Test basic export
    const exportResponse = await fetch('http://localhost:3080/api/university/analytics/export', {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    console.log('Status:', exportResponse.status);
    console.log('Content-Type:', exportResponse.headers.get('content-type'));

    if (exportResponse.ok) {
      const content = await exportResponse.text();
      console.log('Response size:', content.length, 'characters');

      try {
        const jsonData = JSON.parse(content);
        console.log('Export successful!');
        console.log('Keys in response:', Object.keys(jsonData));
      } catch (parseError) {
        console.log('Response is not JSON:', content.substring(0, 200));
      }
    } else {
      const errorText = await exportResponse.text();
      console.log('Error response:', errorText);
    }

  } catch (error) {
    console.error('Error:', error.message);
  }
}

testExportEndpoint();