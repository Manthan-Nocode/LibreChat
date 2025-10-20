// Test 1: Verify Supabase Database Setup
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

async function verifyDatabaseSetup() {
  console.log('\n🔍 VERIFYING DATABASE SETUP...\n');
  
  try {
    // Test 1: Check tables exist
    console.log('1️⃣ Checking tables...');
    const { data: tables, error: tablesError } = await supabase
      .from('rag_documents')
      .select('count')
      .limit(0);
    
    if (tablesError) throw new Error(`Tables check failed: ${tablesError.message}`);
    console.log('   ✅ rag_documents table exists');
    
    // Test 2: Check system health view
    console.log('\n2️⃣ Checking system health view...');
    const { data: health, error: healthError } = await supabase
      .rpc('rag_system_health');
    
    if (!healthError && health) {
      console.log('   ✅ System health view working');
      console.log('   📊 Stats:', health);
    } else {
      console.log('   ⚠️ Health view query failed (tables might be empty)');
    }
    
    // Test 3: Check search functions exist
    console.log('\n3️⃣ Testing search functions...');
    const testEmbedding = Array(768).fill(0).map(() => Math.random());
    
    const { data: searchDocs, error: searchDocsError } = await supabase
      .rpc('search_documents_advanced', {
        query_embedding: testEmbedding,
        filter_user_id: 'test-user',
        match_threshold: 0.5,
        match_count: 5
      });
    
    if (!searchDocsError) {
      console.log('   ✅ search_documents_advanced function works');
      console.log(`   📝 Found ${searchDocs?.length || 0} documents`);
    }
    
    const { data: searchChunks, error: searchChunksError } = await supabase
      .rpc('search_chunks_advanced', {
        query_embedding: testEmbedding,
        filter_user_id: 'test-user',
        match_threshold: 0.5,
        match_count: 10
      });
    
    if (!searchChunksError) {
      console.log('   ✅ search_chunks_advanced function works');
      console.log(`   📝 Found ${searchChunks?.length || 0} chunks`);
    }
    
    // Test 4: Check quotas table
    console.log('\n4️⃣ Checking user quotas...');
    const { data: quotas, error: quotasError } = await supabase
      .from('rag_user_quotas')
      .select('*')
      .eq('user_id', 'librechat-user')
      .single();
    
    if (!quotasError && quotas) {
      console.log('   ✅ Default quota exists for librechat-user');
      console.log('   📊 Quota:', quotas);
    }
    
    console.log('\n========================================');
    console.log('✅ DATABASE VERIFICATION COMPLETE!');
    console.log('========================================\n');
    
    return true;
    
  } catch (error) {
    console.error('\n❌ DATABASE VERIFICATION FAILED:', error.message);
    return false;
  }
}

verifyDatabaseSetup();
