/**
 * Test Script: LangChain RAG Upgrade Verification
 * Tests multi-chunk processing and improved search
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');

const RAG_SERVICE_URL = 'http://localhost:3081';

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

async function testHealth() {
  log('\n📡 TEST 1: Health Check', 'blue');
  try {
    const response = await fetch(`${RAG_SERVICE_URL}/health`);
    const data = await response.json();
    log(`✅ Service is ${data.status}`, 'green');
    log(`   Version: ${data.version}`);
    log(`   Supabase: ${data.supabase_connected ? 'Connected' : 'Disconnected'}`);
    return true;
  } catch (error) {
    log(`❌ Health check failed: ${error.message}`, 'red');
    return false;
  }
}

async function testMultiPageDocument() {
  log('\n📄 TEST 2: Multi-Page Document Processing', 'blue');
  
  // Create a multi-page test document
  const testContent = `
# Page 1: Introduction
This is the introduction to our test document. It explains the purpose and scope of the content.

# Page 2: Background
The background section provides historical context and relevant information needed to understand the topic.

# Page 3: Methodology
Our methodology involves systematic testing and validation of the RAG system's ability to process large documents.

# Page 4: Results
The results demonstrate that the system can handle multiple pages and return relevant chunks.

# Page 5: Conclusion
In conclusion, the LangChain integration successfully enables multi-page document processing.

# Page 6: References
1. Reference A
2. Reference B
3. Reference C

# Page 7: Appendix
Additional technical details and implementation notes.

# Page 8: Acknowledgments
Thanks to all contributors who made this possible.

# Page 9: Future Work
Future enhancements will include hybrid search and better ranking algorithms.

# Page 10: Final Notes
This concludes our comprehensive test document for the RAG system.
`.repeat(2); // ~10 pages worth of content

  try {
    const response = await fetch(`${RAG_SERVICE_URL}/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        file_id: 'test-multipage-' + Date.now(),
        user_id: 'test-user',
        filename: 'test-multipage-document.txt',
        content: testContent,
        mime_type: 'text/plain'
      })
    });

    const data = await response.json();
    
    if (data.success || data.status) {
      log(`✅ Document processed successfully`, 'green');
      log(`   File ID: ${data.file_id}`);
      log(`   Chunks: ${data.chunks || data.chunk_count || 'N/A'}`);
      log(`   Processing time: ${data.processing_time_ms}ms`);
      
      if (data.chunks > 1 || data.chunk_count > 1) {
        log(`   🎉 MULTI-CHUNK PROCESSING WORKING!`, 'green');
      } else {
        log(`   ⚠️  Still using single chunk`, 'yellow');
      }
      
      return data.file_id;
    } else {
      log(`❌ Upload failed: ${data.error}`, 'red');
      return null;
    }
  } catch (error) {
    log(`❌ Test failed: ${error.message}`, 'red');
    return null;
  }
}

async function testChunkSearch(fileId) {
  log('\n🔍 TEST 3: Chunk-Based Search', 'blue');
  
  const queries = [
    'What does the conclusion say?',
    'Tell me about the methodology',
    'What are the references?'
  ];

  for (const query of queries) {
    try {
      log(`\n   Query: "${query}"`, 'yellow');
      
      const response = await fetch(`${RAG_SERVICE_URL}/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          file_id: fileId,
          query: query,
          k: 3
        })
      });

      const results = await response.json();
      
      if (Array.isArray(results) && results.length > 0) {
        log(`   ✅ Found ${results.length} relevant chunks`, 'green');
        
        results.forEach((result, idx) => {
          const [docInfo, distance] = result;
          const similarity = (1 - distance).toFixed(3);
          log(`      Chunk ${idx + 1}: Similarity ${similarity} - "${docInfo.page_content.substring(0, 80)}..."`);
        });
      } else {
        log(`   ⚠️  No results found`, 'yellow');
      }
    } catch (error) {
      log(`   ❌ Query failed: ${error.message}`, 'red');
    }
  }
}

async function testLangChainFeatures() {
  log('\n✨ TEST 4: LangChain Features', 'blue');
  
  // Test 1: Verify RecursiveCharacterTextSplitter
  try {
    const { RecursiveCharacterTextSplitter } = require('@langchain/textsplitters');
    log('   ✅ LangChain text splitters installed', 'green');
    
    // Quick test
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 100,
      chunkOverlap: 20
    });
    
    const testText = 'This is a test. '.repeat(20);
    const chunks = await splitter.splitText(testText);
    
    log(`   ✅ Text splitter working: ${chunks.length} chunks created`, 'green');
  } catch (error) {
    log(`   ❌ LangChain test failed: ${error.message}`, 'red');
  }
}

async function runAllTests() {
  log('\n' + '='.repeat(60), 'blue');
  log('🚀 LANGCHAIN RAG UPGRADE TEST SUITE', 'blue');
  log('='.repeat(60) + '\n', 'blue');

  // Test LangChain features first
  await testLangChainFeatures();

  // Check if service is running
  const isHealthy = await testHealth();
  if (!isHealthy) {
    log('\n⚠️  RAG service is not running. Start it with:', 'yellow');
    log('   node rag-service-fixed.js', 'yellow');
    return;
  }

  // Test multi-page processing
  const fileId = await testMultiPageDocument();
  
  if (fileId) {
    // Wait a bit for processing
    log('\n⏳ Waiting 2 seconds for embeddings to process...', 'yellow');
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Test chunk search
    await testChunkSearch(fileId);
  }

  log('\n' + '='.repeat(60), 'blue');
  log('✅ TEST SUITE COMPLETE', 'green');
  log('='.repeat(60) + '\n', 'blue');
}

// Run tests
runAllTests().catch(error => {
  log(`\n❌ Test suite failed: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
