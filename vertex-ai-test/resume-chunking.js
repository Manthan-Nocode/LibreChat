// Resume incomplete document processing with aggressive rate limiting
const { createClient } = require('@supabase/supabase-js');
const https = require('https');
const fs = require('fs');
require('dotenv').config();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const PROJECT_ID = process.env.GOOGLE_PROJECT_ID;
const LOCATION = process.env.GOOGLE_LOCATION || 'us-central1';
const SERVICE_ACCOUNT_JSON = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;

// Google OAuth token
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
          if (response.access_token) {
            resolve(response.access_token);
          } else {
            reject(new Error('No access token received'));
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
}

// Generate embedding with aggressive rate limit handling
async function generateEmbedding(text, retries = 3) {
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
      const isRateLimit = error.message.includes('429') || error.message.includes('Quota exceeded');
      const backoffTime = isRateLimit ? 10000 * attempt : 2000 * attempt; // 10s, 20s, 30s for rate limits
      console.log(`⚠️ Attempt ${attempt} failed, waiting ${backoffTime/1000}s... (${error.message.substring(0, 100)})`);
      await new Promise(resolve => setTimeout(resolve, backoffTime));
    }
  }
}

// LangChain-style chunking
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

async function resumeProcessing() {
  console.log('\n🔄 RESUMING INCOMPLETE DOCUMENT PROCESSING\n');
  
  try {
    // Find documents with no chunks
    const { data: docs, error: docsError } = await supabase
      .from('rag_documents')
      .select('id, filename, content, chunk_count')
      .order('created_at', { ascending: false });
    
    if (docsError) throw docsError;
    
    for (const doc of docs) {
      // Check if chunks exist
      const { data: existingChunks, error: chunksError } = await supabase
        .from('rag_document_chunks')
        .select('chunk_index')
        .eq('document_id', doc.id);
      
      if (chunksError) throw chunksError;
      
      const existingIndexes = new Set(existingChunks.map(c => c.chunk_index));
      const missing = doc.chunk_count - existingChunks.length;
      
      if (missing === 0) {
        console.log(`✅ Document "${doc.filename}" is complete (${doc.chunk_count} chunks)`);
        continue;
      }
      
      console.log(`\n📄 Resuming "${doc.filename}"`);
      console.log(`   Found: ${existingChunks.length}/${doc.chunk_count} chunks`);
      console.log(`   Missing: ${missing} chunks`);
      console.log(`   Starting from chunk ${existingChunks.length + 1}...\n`);
      
      // Re-chunk the document
      const chunks = await chunkText(doc.content);
      
      // Process only missing chunks
      for (let i = 0; i < chunks.length; i++) {
        if (existingIndexes.has(i)) {
          console.log(`   ⏭️  Skipping chunk ${i + 1} (already exists)`);
          continue;
        }
        
        try {
          console.log(`   🔄 Processing chunk ${i + 1}/${chunks.length}...`);
          const embedding = await generateEmbedding(chunks[i].content);
          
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
            console.error(`   ❌ Save failed:`, insertError.message);
          } else {
            console.log(`   ✅ Chunk ${i + 1} saved`);
          }
          
          // AGGRESSIVE DELAY: 5 seconds between chunks
          if (i < chunks.length - 1) {
            console.log(`   ⏳ Waiting 5 seconds...`);
            await new Promise(resolve => setTimeout(resolve, 5000));
          }
        } catch (error) {
          console.error(`   ❌ Chunk ${i + 1} failed:`, error.message);
          console.log(`\n⚠️  Stopping at chunk ${i + 1}. Run script again to resume from here.`);
          return;
        }
      }
      
      console.log(`\n✅ Document "${doc.filename}" completed!\n`);
    }
    
    console.log('\n========================================');
    console.log('✅ ALL DOCUMENTS PROCESSED!');
    console.log('========================================\n');
    
  } catch (error) {
    console.error('\n❌ ERROR:', error.message);
  }
}

resumeProcessing();
