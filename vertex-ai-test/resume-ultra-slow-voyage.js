// ================================================================
// ULTRA-SLOW VOYAGE AI RESUME SCRIPT
// ================================================================
// Processes documents with 20-second delays (stays under 3 req/min)
// Resumes from where it left off (skips already-processed chunks)
// ================================================================

require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const { VoyageAIClient } = require('voyageai');
const { RecursiveCharacterTextSplitter } = require('@langchain/textsplitters');

// Initialize clients
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const voyageClient = new VoyageAIClient({
  apiKey: process.env.VOYAGE_API_KEY
});

// Generate embedding with Voyage AI
async function generateEmbedding(text, retries = 5) {
  const maxLength = 120000;
  const truncatedText = text.length > maxLength ? text.substring(0, maxLength) : text;
  
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`   [Voyage AI] Generating embedding (attempt ${attempt}/${retries})...`);
      
      const response = await voyageClient.embed({
        input: truncatedText,
        model: 'voyage-3-large',
        inputType: 'document'
      });

      console.log(`   [Voyage AI] ✅ Success (${response.data[0].embedding.length} dimensions)`);
      return response.data[0].embedding;

    } catch (error) {
      console.error(`   [Voyage AI] ❌ Attempt ${attempt} failed:`, error.message);

      if (attempt === retries) {
        throw new Error(`Failed after ${retries} attempts: ${error.message}`);
      }

      // Extreme exponential backoff for free tier
      const backoffTimes = [15000, 30000, 60000, 90000, 120000]; // 15s, 30s, 60s, 90s, 120s
      const backoffTime = backoffTimes[attempt - 1] || 120000;
      
      console.log(`   [Voyage AI] Waiting ${backoffTime/1000}s before retry...`);
      await new Promise(resolve => setTimeout(resolve, backoffTime));
    }
  }
}

// Chunk text using LangChain
async function chunkText(text) {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1500,
    chunkOverlap: 200,
    separators: ["\n\n", "\n", ". ", "! ", "? ", "; ", ", ", " ", ""]
  });
  
  return await splitter.splitText(text);
}

// Main resume function
async function resumeProcessing() {
  console.log('🐢 ULTRA-SLOW MODE: 20-second delays between chunks');
  console.log('📊 Rate limit: ~2.5 requests/min (safely under 3/min free tier)\n');

  try {
    // 1. Find documents that need processing
    const { data: docs, error: fetchError } = await supabase
      .from('rag_documents')
      .select('*')
      .order('created_at', { ascending: false });

    if (fetchError) throw fetchError;

    if (!docs || docs.length === 0) {
      console.log('❌ No documents found in database');
      return;
    }

    console.log(`📚 Found ${docs.length} documents\n`);

    for (const doc of docs) {
      console.log(`\n${'='.repeat(60)}`);
      console.log(`📄 Processing: ${doc.filename}`);
      console.log(`   Document ID: ${doc.id}`);
      console.log(`   Expected chunks: ${doc.chunk_count}`);

      // 2. Check how many chunks already exist
      const { data: existingChunks, error: chunkError } = await supabase
        .from('rag_document_chunks')
        .select('chunk_index')
        .eq('document_id', doc.id)
        .order('chunk_index');

      if (chunkError) throw chunkError;

      const existingIndexes = new Set(existingChunks?.map(c => c.chunk_index) || []);
      console.log(`   Existing chunks: ${existingIndexes.size}/${doc.chunk_count}`);

      if (existingIndexes.size === doc.chunk_count) {
        console.log('   ✅ Already complete, skipping...');
        continue;
      }

      // 3. Re-chunk the document content
      console.log('   📦 Re-chunking document content...');
      const chunks = await chunkText(doc.content);
      console.log(`   📦 Split into ${chunks.length} chunks\n`);

      // 4. Process missing chunks
      let processed = 0;
      for (let i = 0; i < chunks.length; i++) {
        if (existingIndexes.has(i)) {
          console.log(`   ⏭️  Chunk ${i + 1}/${chunks.length}: Already exists, skipping`);
          continue;
        }

        console.log(`   🔄 Chunk ${i + 1}/${chunks.length}: Processing...`);

        try {
          // Generate embedding
          const embedding = await generateEmbedding(chunks[i]);

          // Calculate character positions
          let charPos = 0;
          for (let j = 0; j < i; j++) {
            charPos += chunks[j].length;
          }

          // Save to database
          const { error: insertError } = await supabase
            .from('rag_document_chunks')
            .insert({
              document_id: doc.id,
              chunk_index: i,
              content: chunks[i],
              embedding: embedding,
              start_char: charPos,
              end_char: charPos + chunks[i].length,
              token_count: Math.ceil(chunks[i].length / 4),
              metadata: { source: doc.filename }
            });

          if (insertError) throw insertError;

          processed++;
          console.log(`   ✅ Chunk ${i + 1}/${chunks.length}: Saved successfully`);

          // ULTRA-CONSERVATIVE DELAY: 20 seconds (2.5 req/min)
          if (i < chunks.length - 1) {
            console.log(`   ⏳ Waiting 20 seconds before next chunk...\n`);
            await new Promise(resolve => setTimeout(resolve, 20000));
          }

        } catch (error) {
          console.error(`   ❌ Chunk ${i + 1} failed:`, error.message);
          console.log(`\n💾 Progress saved: ${processed} chunks stored`);
          console.log('🔄 Run this script again to resume from here\n');
          throw error;
        }
      }

      console.log(`\n✅ Document complete: ${processed} new chunks added`);
    }

    console.log('\n' + '='.repeat(60));
    console.log('🎉 ALL DOCUMENTS PROCESSED SUCCESSFULLY!');
    console.log('='.repeat(60) + '\n');

    // Final verification
    const { count: totalChunks } = await supabase
      .from('rag_document_chunks')
      .select('*', { count: 'exact', head: true });

    console.log('📊 FINAL SUMMARY:');
    console.log(`   Total documents: ${docs.length}`);
    console.log(`   Total chunks: ${totalChunks}`);
    console.log(`   Average chunks/doc: ${Math.round(totalChunks / docs.length)}`);
    console.log('\n✅ Ready to test search and query!\n');

  } catch (error) {
    console.error('\n❌ Fatal error:', error.message);
    console.log('🔄 Fix the issue and run again to resume\n');
    process.exit(1);
  }
}

// Run
console.log('\n🚀 Starting Ultra-Slow Resume Processing...\n');
resumeProcessing();
