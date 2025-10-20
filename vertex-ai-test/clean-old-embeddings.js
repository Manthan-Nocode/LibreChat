// ================================================================
// CLEAN OLD 768-DIM EMBEDDINGS FROM DATABASE
// ================================================================
// This script deletes all old Google Vertex AI embeddings (768 dims)
// so you can start fresh with Voyage AI embeddings (1024 dims)
// ================================================================

require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function cleanOldEmbeddings() {
  console.log('🧹 Cleaning old 768-dimensional embeddings...\n');

  try {
    // Count documents with embeddings
    const { count: docCount, error: countError } = await supabase
      .from('rag_documents')
      .select('*', { count: 'exact', head: true })
      .not('embedding', 'is', null);

    if (countError) throw countError;

    if (docCount === 0) {
      console.log('✅ Database is clean - no old embeddings found');
      console.log('You can now upload documents with Voyage AI!\n');
      return;
    }

    console.log(`📊 Found ${docCount} documents with old embeddings`);
    console.log('⚠️  This will delete ALL documents and their chunks');
    console.log('⏳ Deleting...\n');

    // Delete all documents (chunks will cascade)
    const { error: deleteError } = await supabase
      .from('rag_documents')
      .delete()
      .not('embedding', 'is', null);

    if (deleteError) throw deleteError;

    console.log('✅ Successfully deleted old embeddings!\n');
    console.log('═══════════════════════════════════════');
    console.log('📊 CLEANUP SUMMARY');
    console.log('═══════════════════════════════════════');
    console.log(`Documents deleted:     ${docCount}`);
    console.log('Chunks deleted:        Cascaded automatically');
    console.log('Database status:       Clean and ready');
    console.log('Next step:             Upload documents');
    console.log('═══════════════════════════════════════\n');

    console.log('🚀 READY FOR VOYAGE AI!');
    console.log('1. Start service: node rag-service-fixed.js');
    console.log('2. Upload your test PDF');
    console.log('3. Watch it process 60x faster! ⚡\n');

  } catch (error) {
    console.error('❌ Cleanup failed:', error.message);
    process.exit(1);
  }
}

cleanOldEmbeddings();
