require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function analyzeRAG() {
  console.log('\n🔍 SUPABASE RAG DATABASE ANALYSIS');
  console.log('═'.repeat(80));
  console.log('URL:', supabaseUrl);

  try {
    const { data, error } = await supabase
      .from('rag_documents')
      .select('id, file_id, user_id, filename, created_at, metadata');

    if (error) {
      console.error('❌ Error:', error.message);
      process.exit(1);
    }

    console.log('\n📊 RAG Documents Status:');
    console.log(`   Total documents: ${data.length}`);

    if (data.length === 0) {
      console.log('\n✅ RAG DATABASE IS EMPTY - NO MIGRATION NEEDED!');
      console.log('   The RAG service can proceed without any changes.');
      process.exit(0);
    }

    // Analyze user IDs
    const userIds = [...new Set(data.map(d => d.user_id))];
    console.log(`\n👥 Unique users: ${userIds.length}`);
    userIds.forEach(uid => {
      const count = data.filter(d => d.user_id === uid).length;
      console.log(`   - ${uid}: ${count} documents`);
    });

    // Check for university-related fields
    console.log('\n🏢 Checking for university-related fields...');
    let hasUniversityIds = false;
    
    data.forEach(doc => {
      if (doc.metadata) {
        const metadata = typeof doc.metadata === 'string' ? JSON.parse(doc.metadata) : doc.metadata;
        if (metadata.universityId || metadata.university_id) {
          hasUniversityIds = true;
          console.log(`   ⚠️  Found in: ${doc.filename}`);
          console.log(`       File ID: ${doc.file_id}`);
          console.log(`       universityId: ${metadata.universityId || metadata.university_id}`);
        }
      }
    });

    if (!hasUniversityIds) {
      console.log('   ✅ No universityId fields found in metadata');
    }

    // Sample documents
    console.log('\n📄 Sample Documents (first 3):');
    data.slice(0, 3).forEach((doc, i) => {
      console.log(`\n   ${i + 1}. ${doc.filename}`);
      console.log(`      User: ${doc.user_id}`);
      console.log(`      File ID: ${doc.file_id}`);
      console.log(`      Created: ${doc.created_at}`);
      if (doc.metadata) {
        const metadata = typeof doc.metadata === 'string' ? JSON.parse(doc.metadata) : doc.metadata;
        console.log(`      Metadata keys: ${Object.keys(metadata).join(', ')}`);
      }
    });

    // Final assessment
    console.log('\n' + '═'.repeat(80));
    console.log('🎯 MIGRATION ASSESSMENT:');
    console.log('═'.repeat(80));
    
    if (hasUniversityIds) {
      console.log('\n⚠️  ACTION REQUIRED:');
      console.log('   RAG documents contain universityId references in metadata');
      console.log('   These should be updated to companyId after MongoDB migration');
      console.log('\n📝 Next Steps:');
      console.log('   1. Complete MongoDB migration first');
      console.log('   2. Update RAG metadata: universityId → companyId');
      console.log('   3. Update RAG service code if needed');
    } else {
      console.log('\n✅ SAFE TO PROCEED:');
      console.log('   RAG database contains NO university-specific fields');
      console.log('   RAG service is independent from MongoDB schema');
      console.log('   No migration needed for Supabase RAG data');
    }

    console.log('\n📋 RAG System Details:');
    console.log('   - Storage: Supabase (separate from MongoDB)');
    console.log('   - Embeddings: Google Vertex AI text-embedding-004');
    console.log('   - Integration: LibreChat via RAG_API_URL');
    console.log('   - Service Port: 3081');
    console.log('   - Tracking: file_id + user_id (MongoDB independent)');

  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

analyzeRAG();
