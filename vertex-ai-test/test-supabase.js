require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

console.log('🔄 Testing Supabase connection...');

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

console.log('📡 Supabase URL:', supabaseUrl);
console.log('🔑 Service Key present:', !!supabaseServiceKey);

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function testSupabaseConnection() {
  try {
    console.log('\n🧪 Testing simple query...');
    
    // Test basic connection
    const { data, error } = await supabase
      .from('rag_documents')
      .select('count')
      .limit(1);
    
    if (error) {
      if (error.message.includes('relation "rag_documents" does not exist')) {
        console.log('❌ Database tables not created yet!');
        console.log('🔧 Please run the SQL setup script in Supabase SQL Editor:');
        console.log('   1. Go to https://xqetzndglequmtjmtoty.supabase.co');
        console.log('   2. Click "SQL Editor"');
        console.log('   3. Copy and run the content from supabase-setup.sql');
        return false;
      } else {
        console.log('❌ Supabase connection error:', error);
        return false;
      }
    }
    
    console.log('✅ Supabase connection successful!');
    console.log('📊 Query result:', data);
    return true;
    
  } catch (error) {
    console.log('❌ Connection test failed:', error.message);
    return false;
  }
}

testSupabaseConnection();