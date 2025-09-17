const fetch = require('node-fetch');

async function test() {
  const loginRes = await fetch('http://localhost:3080/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'manthantiwari@zohomail.in', password: 'admin123' })
  });
  const { token } = await loginRes.json();
  
  const testRes = await fetch('http://localhost:3080/api/university/admin/test-after-dashboard', {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  
  console.log('Status:', testRes.status);
  console.log('Response:', await testRes.text());
}

test();