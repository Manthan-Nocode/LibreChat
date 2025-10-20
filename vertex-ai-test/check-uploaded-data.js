// Check what data was successfully uploaded before rate limit hit
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

async function checkUploadedData() {
  console.log('\n🔍 CHECKING UPLOADED DATA...\n');
  
  try {
    // Check parent documents
    console.log('1️⃣ Checking parent documents...');
    const { data: docs, error: docsError } = await supabase
      .from('rag_documents')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(5);
    
    if (docsError) throw docsError;
    
    console.log(`   ✅ Found ${docs.length} document(s)`);
    if (docs.length > 0) {
      const latestDoc = docs[0];
      console.log(`\n   📄 Latest Document:`);
      console.log(`      ID: ${latestDoc.id}`);
      console.log(`      File: ${latestDoc.filename}`);
      console.log(`      Size: ${latestDoc.file_size} bytes`);
      console.log(`      Chunk Count: ${latestDoc.chunk_count}`);
      console.log(`      Content Length: ${latestDoc.content.length} chars`);
      console.log(`      Embedding: ${latestDoc.embedding ? 'YES' : 'NO'}`);
      console.log(`      Created: ${latestDoc.created_at}`);
    }
    
    // Check chunks
    console.log('\n2️⃣ Checking document chunks...');
    const { data: chunks, error: chunksError } = await supabase
      .from('rag_document_chunks')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);
    
    if (chunksError) throw chunksError;
    
    console.log(`   ✅ Found ${chunks.length} chunk(s)`);
    
    if (chunks.length > 0) {
      // Group by document
      const chunksByDoc = chunks.reduce((acc, chunk) => {
        if (!acc[chunk.document_id]) acc[chunk.document_id] = [];
        acc[chunk.document_id].push(chunk);
        return acc;
      }, {});
      
      Object.entries(chunksByDoc).forEach(([docId, docChunks]) => {
        console.log(`\n   📦 Document ${docId}:`);
        console.log(`      Total chunks stored: ${docChunks.length}`);
        console.log(`      Chunk indexes: ${docChunks.map(c => c.chunk_index).sort((a, b) => a - b).join(', ')}`);
        
        const latestChunk = docChunks[0];
        console.log(`\n      Latest chunk details:`);
        console.log(`         Index: ${latestChunk.chunk_index}`);
        console.log(`         Content length: ${latestChunk.content.length} chars`);
        console.log(`         Token count: ${latestChunk.token_count || 'N/A'}`);
        console.log(`         Has embedding: ${latestChunk.embedding ? 'YES' : 'NO'}`);
        console.log(`         Content hash: ${latestChunk.content_hash?.substring(0, 16)}...`);
      });
    }
    
    // Check analytics
    console.log('\n3️⃣ Checking analytics...');
    const { data: analytics, error: analyticsError } = await supabase
      .from('rag_analytics')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(10);
    
    if (!analyticsError) {
      console.log(`   ✅ Found ${analytics.length} analytics record(s)`);
      if (analytics.length > 0) {
        const latest = analytics[0];
        console.log(`      Latest: ${latest.action} at ${latest.created_at}`);
      }
    }
    
    console.log('\n========================================');
    console.log('✅ DATA CHECK COMPLETE!');
    console.log('========================================\n');
    
  } catch (error) {
    console.error('\n❌ DATA CHECK FAILED:', error.message);
  }
}

checkUploadedData();
