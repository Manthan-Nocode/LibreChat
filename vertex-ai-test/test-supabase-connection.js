/**
 * Quick Supabase Connection Test
 */

require('dotenv').config();

async function testSupabaseConnection() {
  console.log('\n🧪 Testing Supabase Connection...\n');
  
  try {
    const { createClient } = require('@supabase/supabase-js');
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
    
    console.log(`📡 Supabase URL: ${supabaseUrl}`);
    console.log(`🔑 Service Key: ${supabaseServiceKey ? '✅ Present' : '❌ Missing'}\n`);
    
    if (!supabaseUrl || !supabaseServiceKey) {
      console.log('❌ Missing Supabase credentials in .env file\n');
      process.exit(1);
    }
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    // Test 1: Simple select
    console.log('TEST 1: Simple SELECT query...');
    const { data: docs, error: selectError } = await supabase
      .from('rag_documents')
      .select('id, filename, created_at')
      .limit(3);
    
    if (selectError) {
      console.log('❌ SELECT failed:', selectError.message);
      throw selectError;
    }
    
    console.log(`✅ SELECT successful: Found ${docs.length} documents\n`);
    
    // Test 2: Insert test record
    console.log('TEST 2: INSERT test record...');
    const testId = 'test-connection-' + Date.now();
    const { data: insertData, error: insertError } = await supabase
      .from('rag_documents')
      .insert({
        file_id: testId,
        user_id: 'test-user',
        filename: 'connection-test.txt',
        content: 'This is a connection test',
        embedding: new Array(768).fill(0.1), // Dummy embedding
        file_size: 24,
        mime_type: 'text/plain',
        chunk_count: 1,
        metadata: { test: true }
      })
      .select()
      .single();
    
    if (insertError) {
      console.log('❌ INSERT failed:', insertError);
      console.log('   Code:', insertError.code);
      console.log('   Message:', insertError.message);
      console.log('   Details:', insertError.details);
      console.log('   Hint:', insertError.hint);
      throw insertError;
    }
    
    console.log(`✅ INSERT successful: ID = ${insertData.id}\n`);
    
    // Test 3: Delete test record
    console.log('TEST 3: DELETE test record...');
    const { error: deleteError } = await supabase
      .from('rag_documents')
      .delete()
      .eq('file_id', testId);
    
    if (deleteError) {
      console.log('⚠️ DELETE failed:', deleteError.message);
    } else {
      console.log(`✅ DELETE successful\n`);
    }
    
    console.log('🎉 ALL TESTS PASSED! Supabase connection is working.\n');
    
  } catch (error) {
    console.log('\n❌ SUPABASE CONNECTION FAILED:');
    console.log('   Error:', error.message);
    console.log('   Stack:', error.stack);
    console.log('\n💡 POSSIBLE FIXES:');
    console.log('   1. Check .env file has correct SUPABASE_URL and SUPABASE_SERVICE_KEY');
    console.log('   2. Verify Supabase project is not paused/deleted');
    console.log('   3. Check firewall/antivirus is not blocking Supabase');
    console.log('   4. Try: npm install @supabase/supabase-js@latest\n');
    process.exit(1);
  }
}

testSupabaseConnection();
