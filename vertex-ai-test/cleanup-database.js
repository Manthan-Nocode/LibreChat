// Clean up test documents to start fresh
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

async function cleanup() {
  console.log('\n🧹 CLEANING UP TEST DOCUMENTS...\n');
  
  // Delete all documents (chunks will cascade delete)
  const { error } = await supabase
    .from('rag_documents')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete all
  
  if (error) {
    console.error('❌ Cleanup failed:', error.message);
  } else {
    console.log('✅ All test documents deleted');
    console.log('✅ Database ready for fresh upload\n');
  }
}

cleanup();
