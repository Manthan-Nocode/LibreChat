// ULTRA-CONSERVATIVE: Resume with 15-second delays (stays under 5/min limit)
const { createClient } = require('@supabase/supabase-js');
const https = require('https');
require('dotenv').config();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const PROJECT_ID = process.env.GOOGLE_PROJECT_ID;
const LOCATION = process.env.GOOGLE_LOCATION || 'us-central1';
const SERVICE_ACCOUNT_JSON = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;

// Get OAuth token
async function getAccessToken() {
  const credentials = JSON.parse(SERVICE_ACCOUNT_JSON);
  const now = Math.floor(Date.now() / 1000);
  
  const payload = {
    iss: credentials.client_email,
    sub: credentials.client_email,
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/cloud-platform'
  };
  
  const header = { alg: 'RS256', typ: 'JWT' };
  const crypto = require('crypto');
  const base64url = (str) => Buffer.from(str).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  
  const headerStr = base64url(JSON.stringify(header));
  const payloadStr = base64url(JSON.stringify(payload));
  const signatureInput = `${headerStr}.${payloadStr}`;
  const signature = crypto.createSign('RSA-SHA256').update(signatureInput).sign(credentials.private_key, 'base64');
  const signatureUrl = signature.replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const jwt = `${signatureInput}.${signatureUrl}`;
  
  return new Promise((resolve, reject) => {
    const postData = `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`;
    const options = {
      hostname: 'oauth2.googleapis.com',
      port: 443,
      path: '/token',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData)
      }
    };
    
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          const response = JSON.parse(data);
          resolve(response.access_token || reject(new Error('No token')));
        } catch (error) {
          reject(error);
        }
      });
    });
    
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

// Generate embedding with EXTREME backoff
async function generateEmbedding(text, retries = 5) {
  const maxLength = 15000;
  const truncatedText = text.length > maxLength ? text.substring(0, maxLength) : text;
  const accessToken = await getAccessToken();
  const requestBody = { instances: [{ content: truncatedText }] };
  
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await new Promise((resolve, reject) => {
        const postData = JSON.stringify(requestBody);
        const options = {
          hostname: `${LOCATION}-aiplatform.googleapis.com`,
          port: 443,
          path: `/v1/projects/${PROJECT_ID}/locations/${LOCATION}/publishers/google/models/text-embedding-004:predict`,
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(postData)
          }
        };
        
        const req = https.request(options, (res) => {
          let data = '';
          res.on('data', (chunk) => data += chunk);
          res.on('end', () => {
            try {
              const response = JSON.parse(data);
              if (res.statusCode !== 200) {
                reject(new Error(`Vertex AI returned ${res.statusCode}: ${response.error?.message || JSON.stringify(response)}`));
                return;
              }
              if (response.predictions?.[0]?.embeddings?.values) {
                resolve(response.predictions[0].embeddings.values);
              } else {
                reject(new Error('No embeddings received'));
              }
            } catch (error) {
              reject(error);
            }
          });
        });
        
        req.on('error', reject);
        req.write(postData);
        req.end();
      });
    } catch (error) {
      if (attempt === retries) throw error;
      
      // EXTREME backoff: 15s, 30s, 60s, 90s, 120s
      const backoffTime = 15000 * attempt;
      console.log(`⚠️ Attempt ${attempt}/${retries} failed, waiting ${backoffTime/1000}s...`);
      console.log(`   Error: ${error.message.substring(0, 100)}`);
      await new Promise(resolve => setTimeout(resolve, backoffTime));
    }
  }
}

// LangChain chunking
const { RecursiveCharacterTextSplitter } = require('@langchain/textsplitters');

async function chunkText(text) {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1500,
    chunkOverlap: 200,
    separators: ["\n\n", "\n", ". ", "! ", "? ", "; ", ", ", " ", ""]
  });
  const chunks = await splitter.splitText(text);
  return chunks.map((chunk, index) => ({
    content: chunk,
    chunk_index: index,
    token_count: Math.ceil(chunk.length / 4),
    start_char: index * 1500,
    end_char: (index + 1) * 1500
  }));
}

async function resumeWithSlowDelay() {
  console.log('\n🐢 ULTRA-CONSERVATIVE MODE: 15-second delays\n');
  console.log('⏱️  This will take ~3 minutes for 12 chunks');
  console.log('📊 Rate: 4 requests/min (stays under 5/min limit)\n');
  
  try {
    // Find incomplete documents
    const { data: docs, error: docsError } = await supabase
      .from('rag_documents')
      .select('id, filename, content, chunk_count')
      .order('created_at', { ascending: false });
    
    if (docsError) throw docsError;
    
    for (const doc of docs) {
      // Check existing chunks
      const { data: existingChunks } = await supabase
        .from('rag_document_chunks')
        .select('chunk_index')
        .eq('document_id', doc.id);
      
      const existingIndexes = new Set((existingChunks || []).map(c => c.chunk_index));
      const missing = doc.chunk_count - existingChunks.length;
      
      if (missing === 0) {
        console.log(`✅ "${doc.filename}" is complete (${doc.chunk_count} chunks)\n`);
        continue;
      }
      
      console.log(`📄 Resuming: "${doc.filename}"`);
      console.log(`   Existing: ${existingChunks.length}/${doc.chunk_count} chunks`);
      console.log(`   Missing: ${missing} chunks`);
      console.log(`   Est. time: ~${Math.ceil(missing * 15 / 60)} minutes\n`);
      
      // Re-chunk
      const chunks = await chunkText(doc.content);
      let processed = 0;
      
      // Process missing chunks
      for (let i = 0; i < chunks.length; i++) {
        if (existingIndexes.has(i)) {
          console.log(`   ⏭️  Skip chunk ${i + 1} (exists)`);
          continue;
        }
        
        try {
          console.log(`   🔄 Chunk ${i + 1}/${chunks.length} - Generating embedding...`);
          const startTime = Date.now();
          
          const embedding = await generateEmbedding(chunks[i].content);
          
          const embedTime = Date.now() - startTime;
          console.log(`      ✅ Embedding ready (${embedTime}ms)`);
          
          // Save immediately
          const { error: insertError } = await supabase
            .from('rag_document_chunks')
            .insert({
              document_id: doc.id,
              chunk_index: i,
              content: chunks[i].content,
              embedding: embedding,
              token_count: chunks[i].token_count,
              start_char: chunks[i].start_char,
              end_char: chunks[i].end_char
            });
          
          if (insertError) {
            console.error(`      ❌ Save failed:`, insertError.message);
          } else {
            processed++;
            console.log(`      💾 Saved to database`);
          }
          
          // 15-second delay (4 requests/min = stays under 5/min limit)
          if (i < chunks.length - 1 && !existingIndexes.has(i + 1)) {
            console.log(`      ⏳ Waiting 15 seconds...`);
            console.log(`      📊 Progress: ${processed}/${missing} new chunks saved\n`);
            await new Promise(resolve => setTimeout(resolve, 15000));
          }
          
        } catch (error) {
          console.error(`\n   ❌ Chunk ${i + 1} failed:`, error.message);
          console.log(`\n   ⚠️  Processed ${processed}/${missing} chunks before error`);
          console.log(`   💡 Run script again to resume from chunk ${i + 1}\n`);
          return;
        }
      }
      
      console.log(`\n✅ Document complete! Saved ${processed} new chunks\n`);
    }
    
    console.log('========================================');
    console.log('✅ ALL DOCUMENTS PROCESSED!');
    console.log('========================================\n');
    
  } catch (error) {
    console.error('\n❌ ERROR:', error.message);
  }
}

resumeWithSlowDelay();
