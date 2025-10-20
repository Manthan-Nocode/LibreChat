// Debug: Check document content length
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

async function debugDocuments() {
  const { data: docs } = await supabase
    .from('rag_documents')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(3);
  
  docs.forEach(doc => {
    console.log(`\n📄 Document: ${doc.filename}`);
    console.log(`   ID: ${doc.id}`);
    console.log(`   Content length: ${doc.content.length} chars (should be 47,744 for full PDF)`);
    console.log(`   Chunk count: ${doc.chunk_count}`);
    console.log(`   Status: ${doc.processing_status}`);
    console.log(`   Metadata:`, doc.metadata);
    console.log(`   Content preview: ${doc.content.substring(0, 200)}...`);
  });
  
  const { data: chunks } = await supabase
    .from('rag_document_chunks')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(10);
  
  console.log(`\n📦 Total chunks in database: ${chunks.length}`);
  chunks.forEach(c => {
    console.log(`   Chunk ${c.chunk_index}: ${c.content.length} chars`);
  });
}

debugDocuments();
