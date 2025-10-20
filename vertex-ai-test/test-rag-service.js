require('dotenv').config();
const http = require('http');

// Test configuration
const RAG_SERVICE_URL = 'http://localhost:3081';
const TEST_USER_ID = 'test-user-2025';

// Test documents
const testDocuments = [
  {
    file_id: 'doc-001-uniai',
    filename: 'AI_Introduction.txt',
    content: 'Artificial Intelligence (AI) is a branch of computer science that aims to create intelligent machines. AI systems can perform tasks that typically require human intelligence, such as visual perception, speech recognition, decision-making, and language translation. Machine learning is a subset of AI that enables computers to learn and improve from experience without being explicitly programmed.',
    mime_type: 'text/plain'
  },
  {
    file_id: 'doc-002-uniai',
    filename: 'LibreChat_Overview.md',
    content: 'LibreChat is an open-source ChatGPT alternative that allows you to run your own AI chatbot. It supports multiple AI providers including OpenAI, Google, Anthropic, and more. LibreChat features conversation management, plugin support, and user authentication. The platform is highly customizable and can be self-hosted for privacy and control.',
    mime_type: 'text/markdown'
  },
  {
    file_id: 'doc-003-uniai',
    filename: 'RAG_Technology.txt',
    content: 'Retrieval-Augmented Generation (RAG) combines the power of large language models with external knowledge sources. RAG systems first retrieve relevant information from a knowledge base, then use that information to generate more accurate and contextual responses. This approach helps reduce hallucinations and provides up-to-date information that may not be in the model training data. Vector databases like Supabase with pgvector are commonly used for storing and searching document embeddings.',
    mime_type: 'text/plain'
  }
];

// Test queries
const testQueries = [
  'What is machine learning?',
  'How does LibreChat work?',
  'Explain RAG technology',
  'What are vector databases used for?',
  'Tell me about AI chatbots'
];

// Helper function to make HTTP requests
function makeRequest(method, path, data = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(RAG_SERVICE_URL + path);
    
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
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

// Test functions
async function testHealthCheck() {
  console.log('\n🏥 Testing Health Check...');
  try {
    const response = await makeRequest('GET', '/health');
    
    if (response.status === 200) {
      console.log('✅ Health check passed:', response.data);
      return true;
    } else {
      console.log('❌ Health check failed:', response.status, response.data);
      return false;
    }
  } catch (error) {
    console.log('❌ Health check error:', error.message);
    return false;
  }
}

async function testDocumentUpload(document) {
  console.log(`\n📄 Uploading: ${document.filename}`);
  try {
    const uploadData = {
      ...document,
      user_id: TEST_USER_ID,
      file_size: document.content.length
    };

    const response = await makeRequest('POST', '/upload', uploadData);
    
    if (response.status === 200 || response.status === 409) {
      console.log('✅ Upload successful:', {
        file_id: response.data.file_id,
        filename: response.data.filename,
        chunks: response.data.chunks_created,
        processing_time: response.data.processing_time_ms + 'ms',
        embedding_dims: response.data.embedding_dimensions
      });
      return true;
    } else {
      console.log('❌ Upload failed:', response.status, response.data);
      return false;
    }
  } catch (error) {
    console.log('❌ Upload error:', error.message);
    return false;
  }
}

async function testDocumentSearch(query) {
  console.log(`\n🔍 Searching: "${query}"`);
  try {
    const searchData = {
      query: query,
      user_id: TEST_USER_ID,
      match_threshold: 0.6,
      match_count: 3,
      search_chunks: true
    };

    const response = await makeRequest('POST', '/search', searchData);
    
    if (response.status === 200) {
      console.log('✅ Search successful:', {
        query: response.data.query,
        results_found: response.data.total_results,
        processing_time: response.data.processing_time_ms + 'ms',
        search_type: response.data.search_type
      });

      if (response.data.results.length > 0) {
        console.log('📊 Top result:');
        const topResult = response.data.results[0];
        console.log(`   - File: ${topResult.filename}`);
        console.log(`   - Similarity: ${(topResult.similarity * 100).toFixed(1)}%`);
        console.log(`   - Content: ${topResult.chunk_content?.slice(0, 100)}...`);
      }
      
      return true;
    } else {
      console.log('❌ Search failed:', response.status, response.data);
      return false;
    }
  } catch (error) {
    console.log('❌ Search error:', error.message);
    return false;
  }
}

async function testUserDocuments() {
  console.log('\n📚 Fetching user documents...');
  try {
    const response = await makeRequest('GET', `/documents/${TEST_USER_ID}`);
    
    if (response.status === 200) {
      console.log('✅ Documents fetch successful:', {
        total_documents: response.data.total,
        documents: response.data.documents.map(doc => ({
          filename: doc.filename,
          chunks: doc.chunk_count,
          created: new Date(doc.created_at).toLocaleString()
        }))
      });
      return true;
    } else {
      console.log('❌ Documents fetch failed:', response.status, response.data);
      return false;
    }
  } catch (error) {
    console.log('❌ Documents fetch error:', error.message);
    return false;
  }
}

async function testAnalytics() {
  console.log('\n📈 Fetching analytics...');
  try {
    const response = await makeRequest('GET', `/analytics/${TEST_USER_ID}?days=7`);
    
    if (response.status === 200) {
      console.log('✅ Analytics fetch successful:', {
        total_operations: response.data.total_operations,
        uploads: response.data.uploads,
        searches: response.data.searches,
        avg_processing_time: response.data.avg_processing_time + 'ms'
      });
      return true;
    } else {
      console.log('❌ Analytics fetch failed:', response.status, response.data);
      return false;
    }
  } catch (error) {
    console.log('❌ Analytics fetch error:', error.message);
    return false;
  }
}

// Main test runner
async function runFullTest() {
  console.log('🚀 Starting UNIAI RAG Service Full Test Suite');
  console.log('=' .repeat(60));
  
  const results = {
    health: false,
    uploads: 0,
    searches: 0,
    documents: false,
    analytics: false
  };

  // Test 1: Health check
  results.health = await testHealthCheck();
  if (!results.health) {
    console.log('\n❌ RAG service is not running. Please start it first with:');
    console.log('   node rag-service.js');
    return;
  }

  // Wait a bit between tests
  await new Promise(resolve => setTimeout(resolve, 1000));

  // Test 2: Document uploads
  for (const doc of testDocuments) {
    const success = await testDocumentUpload(doc);
    if (success) results.uploads++;
    await new Promise(resolve => setTimeout(resolve, 1500)); // Wait between uploads
  }

  // Test 3: Document searches
  for (const query of testQueries) {
    const success = await testDocumentSearch(query);
    if (success) results.searches++;
    await new Promise(resolve => setTimeout(resolve, 1000)); // Wait between searches
  }

  // Test 4: User documents
  results.documents = await testUserDocuments();

  // Test 5: Analytics
  results.analytics = await testAnalytics();

  // Final results
  console.log('\n' + '=' .repeat(60));
  console.log('🏁 UNIAI RAG Service Test Results');
  console.log('=' .repeat(60));
  
  console.log(`✅ Health Check: ${results.health ? 'PASS' : 'FAIL'}`);
  console.log(`✅ Document Uploads: ${results.uploads}/${testDocuments.length} successful`);
  console.log(`✅ Search Queries: ${results.searches}/${testQueries.length} successful`);
  console.log(`✅ User Documents: ${results.documents ? 'PASS' : 'FAIL'}`);
  console.log(`✅ Analytics: ${results.analytics ? 'PASS' : 'FAIL'}`);

  const totalTests = 5;
  const passedTests = [
    results.health,
    results.uploads === testDocuments.length,
    results.searches === testQueries.length,
    results.documents,
    results.analytics
  ].filter(Boolean).length;

  if (passedTests === totalTests) {
    console.log('\n🎉 ALL TESTS PASSED! UNIAI RAG Service is working perfectly!');
    console.log('🔗 Ready for LibreChat integration!');
  } else {
    console.log(`\n⚠️  ${passedTests}/${totalTests} tests passed. Check the logs above for issues.`);
  }
}

// Run the tests
if (require.main === module) {
  runFullTest().catch(console.error);
}

module.exports = { runFullTest, testHealthCheck, testDocumentUpload, testDocumentSearch };