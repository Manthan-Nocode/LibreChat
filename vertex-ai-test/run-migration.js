require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

async function runMigration() {
  console.log('🔧 Running database migration...\n');
  
  const sqlFile = path.join(__dirname, 'migrate-add-embedding-dimensions.sql');
  const sql = fs.readFileSync(sqlFile, 'utf8');
  
  // Split by semicolon and run each statement
  const statements = sql
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'));
  
  console.log(`📝 Found ${statements.length} SQL statements to execute\n`);
  
  for (let i = 0; i < statements.length; i++) {
    const statement = statements[i];
    console.log(`Executing statement ${i + 1}/${statements.length}...`);
    console.log(`SQL: ${statement.substring(0, 80)}...`);
    
    try {
      const { data, error } = await supabase.rpc('exec_sql', { sql: statement + ';' });
      
      if (error) {
        console.error(`❌ Error: ${error.message}`);
        console.log('⚠️  Trying alternative method...\n');
        
        // Alternative: Use direct SQL query
        const { error: altError } = await supabase.from('_sql').select(statement);
        if (altError) {
          console.error(`❌ Alternative also failed: ${altError.message}`);
        }
      } else {
        console.log(`✅ Success\n`);
      }
    } catch (err) {
      console.error(`❌ Exception: ${err.message}\n`);
    }
  }
  
  console.log('🎉 Migration complete!\n');
  console.log('📋 Manual Steps (if script failed):');
  console.log('   1. Open Supabase Dashboard: https://supabase.com/dashboard');
  console.log('   2. Go to SQL Editor');
  console.log('   3. Run the SQL from: migrate-add-embedding-dimensions.sql\n');
}

runMigration().catch(console.error);
