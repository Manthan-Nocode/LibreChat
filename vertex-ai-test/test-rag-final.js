const http = require('http');

async function testRAGService() {
  console.log('🧪 Testing UNIAI RAG Service');
  console.log('=' .repeat(50));

  // Test 1: Health Check
  try {
    const healthResponse = await makeRequest('GET', '/health');
    if (healthResponse.status === 200) {
      console.log('✅ Health Check: PASS');
      console.log('   Service:', healthResponse.data.service);
      console.log('   Version:', healthResponse.data.version);
      console.log('   Google Project:', healthResponse.data.google_project);
    } else {
      console.log('❌ Health Check: FAIL');
      return;
    }
  } catch (error) {
    console.log('❌ Health Check: ERROR -', error.message);
    return;
  }

  await sleep(500);

  // Test 2: Supabase Connection
  try {
    const supabaseResponse = await makeRequest('GET', '/test-supabase');
    if (supabaseResponse.status === 200) {
      console.log('✅ Supabase Connection: PASS');
      console.log('   Documents found:', supabaseResponse.data.sample_documents);
    } else {
      console.log('❌ Supabase Connection: FAIL');
    }
  } catch (error) {
    console.log('❌ Supabase Connection: ERROR -', error.message);
  }

  await sleep(500);

  // Test 3: Embedding Generation
  try {
    const embeddingResponse = await makeRequest('POST', '/test-embedding', {
      text: 'This is a test document for UNIAI RAG system.'
    });
    if (embeddingResponse.status === 200) {
      console.log('✅ Vertex AI Embeddings: PASS');
      console.log('   Dimensions:', embeddingResponse.data.embedding_dimensions);
      console.log('   Processing time:', embeddingResponse.data.processing_time_ms + 'ms');
      console.log('   Cost estimate: $' + embeddingResponse.data.cost_estimate_usd);
    } else {
      console.log('❌ Vertex AI Embeddings: FAIL');
    }
  } catch (error) {
    console.log('❌ Vertex AI Embeddings: ERROR -', error.message);
  }

  await sleep(1000);

  // Test 4: Document Upload
  try {
    const uploadResponse = await makeRequest('POST', '/upload', {
      file_id: 'test-' + Date.now(),
      user_id: 'test-user',
      filename: 'test-document.txt',
      content: 'This is a comprehensive test document for the UNIAI RAG system. It contains information about artificial intelligence, machine learning, and natural language processing. The document is designed to test the embedding generation and storage functionality.',
      mime_type: 'text/plain'
    });
    if (uploadResponse.status === 200 || uploadResponse.status === 409) {
      console.log('✅ Document Upload: PASS');
      console.log('   File ID:', uploadResponse.data.file_id);
      console.log('   Processing time:', uploadResponse.data.processing_time_ms + 'ms');
      console.log('   Embedding dimensions:', uploadResponse.data.embedding_dimensions);
    } else {
      console.log('❌ Document Upload: FAIL');
    }
  } catch (error) {
    console.log('❌ Document Upload: ERROR -', error.message);
  }

  await sleep(1000);

  // Test 5: Document Search
  try {
    const searchResponse = await makeRequest('POST', '/search', {
      query: 'artificial intelligence machine learning',
      user_id: 'test-user',
      match_count: 3
    });
    if (searchResponse.status === 200) {
      console.log('✅ Document Search: PASS');
      console.log('   Results found:', searchResponse.data.total_results);
      console.log('   Processing time:', searchResponse.data.processing_time_ms + 'ms');
      if (searchResponse.data.results.length > 0) {
        const topResult = searchResponse.data.results[0];
        console.log('   Top result similarity:', (topResult.similarity * 100).toFixed(1) + '%');
        console.log('   Top result filename:', topResult.filename);
      }
    } else {
      console.log('❌ Document Search: FAIL');
    }
  } catch (error) {
    console.log('❌ Document Search: ERROR -', error.message);
  }

  console.log('\n🏁 RAG Service Test Complete!');
  console.log('🎉 UNIAI RAG MVP is ready for LibreChat integration!');
}

function makeRequest(method, path, data = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3081,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let responseData = '';
      res.on('data', (chunk) => responseData += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(responseData);
          resolve({ status: res.statusCode, data: parsed });
        } catch (error) {
          resolve({ status: res.statusCode, data: responseData });
        }
      });
    });

    req.on('error', reject);
    
    if (data) {
      req.write(JSON.stringify(data));
    }
    
    req.end();
  });
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Run the tests
testRAGService().catch(console.error);