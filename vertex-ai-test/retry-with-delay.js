// Simple retry script - uploads a smaller test document
const FormData = require('form-data');
const fs = require('fs');
const axios = require('axios');

async function retryUpload() {
  console.log('\n🔄 RETRY UPLOAD WITH 2-SECOND DELAYS\n');
  console.log('⏰ Waiting 60 seconds for quota to reset...\n');
  
  // Wait 1 minute
  await new Promise(resolve => setTimeout(resolve, 60000));
  
  console.log('✅ Starting upload...\n');
  
  // Create a small test file (3 chunks max)
  const testContent = `
# Test Document for Rate Limit Testing

## Section 1
This is the first section of our test document. It contains enough text to create one chunk.
Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.

## Section 2  
This is the second section with more test content to ensure proper chunking.
Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.
Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.

## Section 3
Final section to complete our test document with sufficient content for testing.
The quick brown fox jumps over the lazy dog. This pangram contains every letter of the alphabet.
Testing, testing, one two three. This is a test of the emergency broadcast system.
`.repeat(3); // Repeat to make ~3 chunks

  const testFile = 'c:\\Users\\manth\\Downloads\\University AI\\LibreChat\\vertex-ai-test\\test-small-doc.txt';
  fs.writeFileSync(testFile, testContent);
  
  const form = new FormData();
  form.append('file', fs.createReadStream(testFile));
  form.append('file_id', 'test-' + Date.now());
  
  try {
    console.log('📤 Uploading test document...\n');
    const response = await axios.post('http://localhost:3081/upload', form, {
      headers: form.getHeaders(),
      maxContentLength: Infinity,
      maxBodyLength: Infinity
    });
    
    console.log('\n✅ SUCCESS!');
    console.log(response.data);
    
    // Cleanup
    fs.unlinkSync(testFile);
    
  } catch (error) {
    console.error('\n❌ FAILED:', error.response?.data || error.message);
    fs.unlinkSync(testFile);
  }
}

retryUpload();
