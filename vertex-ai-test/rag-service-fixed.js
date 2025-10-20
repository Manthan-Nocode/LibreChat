require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const { RecursiveCharacterTextSplitter } = require('@langchain/textsplitters');
const { VoyageAIClient } = require('voyageai');

const app = express();
const PORT = process.env.RAG_SERVICE_PORT || 3081;

// Multer configuration for file uploads
const upload = multer({ dest: 'uploads/' });

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Initialize Supabase client with error handling
let supabase = null;
try {
  console.log('📡 Initializing Supabase client...');
  const { createClient } = require('@supabase/supabase-js');
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
  
  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('Missing Supabase credentials in environment');
  }
  
  supabase = createClient(supabaseUrl, supabaseServiceKey);
  console.log('✅ Supabase client initialized');
} catch (error) {
  console.error('❌ Supabase initialization failed:', error.message);
  process.exit(1);
}

// Initialize Voyage AI client
let voyageClient = null;
try {
  const VOYAGE_API_KEY = process.env.VOYAGE_API_KEY;
  
  if (!VOYAGE_API_KEY) {
    throw new Error('Missing VOYAGE_API_KEY in environment');
  }
  
  voyageClient = new VoyageAIClient({ apiKey: VOYAGE_API_KEY });
  console.log('✅ Voyage AI client initialized');
  console.log('🚀 Using voyage-3-large model (1024 dimensions, 300 req/min)');
} catch (error) {
  console.error('❌ Voyage AI initialization failed:', error.message);
  process.exit(1);
}

// Generate embeddings using Voyage AI
async function generateEmbedding(text, retries = 3) {
  // Voyage AI supports up to 32K tokens (~120K chars)
  const maxLength = 120000;
  const truncatedText = text.length > maxLength ? text.substring(0, maxLength) : text;
  
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`[Voyage AI] Generating embedding (attempt ${attempt}/${retries})...`);
      
      const response = await voyageClient.embed({
        input: truncatedText,
        model: 'voyage-3-large',
        inputType: 'document' // Use 'document' for uploads, 'query' for searches
      });

      console.log(`[Voyage AI] ✅ Embedding generated (${response.data[0].embedding.length} dimensions)`);
      return response.data[0].embedding; // 1024 dimensions

    } catch (error) {
      console.error(`[Voyage AI] ❌ Error on attempt ${attempt}:`, error.message);

      // Check for authentication error
      if (error.response?.status === 401 || error.message.includes('unauthorized')) {
        throw new Error('Voyage AI authentication failed. Check your API key.');
      }

      if (attempt === retries) {
        throw new Error(`Voyage AI embedding failed after ${retries} attempts: ${error.message}`);
      }

      // Check if it's a rate limit error (429) - rare with 300/min
      const isRateLimit = error.response?.status === 429 || error.message.includes('rate limit');
      const backoffTime = isRateLimit ? 2000 * attempt : 1000 * attempt; // 2s, 4s, 8s for rate limits
      
      console.log(`[Voyage AI] Retrying in ${backoffTime/1000}s...`);
      await new Promise(resolve => setTimeout(resolve, backoffTime));
    }
  }
}

// ✨ LANGCHAIN INTEGRATION: Advanced chunking function
async function chunkTextAdvanced(text, filename = '') {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1500,           // ~375 tokens (1 token ≈ 4 chars)
    chunkOverlap: 200,         // Preserve context between chunks
    separators: ["\n\n", "\n", ". ", "! ", "? ", "; ", ", ", " ", ""],
    lengthFunction: (text) => Math.ceil(text.length / 4)  // Token estimate
  });
  
  const chunks = await splitter.splitText(text);
  
  return chunks.map((chunk, index) => ({
    content: chunk,
    chunk_index: index,
    token_count: Math.ceil(chunk.length / 4),
    start_char: index * 1500,
    end_char: (index + 1) * 1500,
    metadata: {
      total_chunks: chunks.length,
      filename: filename
    }
  }));
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    service: 'UNIAI RAG MVP',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    supabase_connected: !!supabase,
    google_project: PROJECT_ID
  });
});

// Test embedding endpoint
app.post('/test-embedding', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) {
      return res.status(400).json({ error: 'Text is required' });
    }
    
    console.log('🧪 Testing embedding for:', text.slice(0, 50) + '...');
    const startTime = Date.now();
    
    const embedding = await generateEmbedding(text);
    const processingTime = Date.now() - startTime;
    
    res.json({
      success: true,
      text: text.slice(0, 100) + (text.length > 100 ? '...' : ''),
      embedding_dimensions: embedding.length,
      processing_time_ms: processingTime,
      cost_estimate_usd: 0.000008
    });
    
  } catch (error) {
    console.error('❌ Embedding test failed:', error);
    res.status(500).json({
      error: 'Embedding test failed',
      details: error.message
    });
  }
});

// Test Supabase endpoint
app.get('/test-supabase', async (req, res) => {
  try {
    console.log('🧪 Testing Supabase connection...');
    
    const { data, error } = await supabase
      .from('rag_documents')
      .select('id, filename, created_at')
      .limit(3);
    
    if (error) throw error;
    
    res.json({
      success: true,
      message: 'Supabase connection working',
      sample_documents: data.length,
      documents: data
    });
    
  } catch (error) {
    console.error('❌ Supabase test failed:', error);
    res.status(500).json({
      error: 'Supabase test failed',
      details: error.message
    });
  }
});

// Upload document endpoint (simplified)
app.post('/upload', async (req, res) => {
  try {
    const { 
      file_id, 
      user_id, 
      filename, 
      content, 
      mime_type = 'text/plain' 
    } = req.body;

    if (!file_id || !user_id || !filename || !content) {
      return res.status(400).json({ 
        error: 'Missing required fields: file_id, user_id, filename, content' 
      });
    }

    console.log(`📄 Processing: ${filename} (${content.length} chars)`);
    const startTime = Date.now();

    // ✨ LANGCHAIN: Split into chunks
    const chunks = await chunkTextAdvanced(content, filename);
    console.log(`📦 Split into ${chunks.length} chunks using LangChain`);

    // Create parent document with summary
    const summaryText = content.substring(0, 2000);
    const summaryEmbedding = await generateEmbedding(summaryText);
    
    const { data: document, error: docError } = await supabase
      .from('rag_documents')
      .insert({
        file_id,
        user_id,
        filename,
        content: summaryText,
        embedding: summaryEmbedding,
        file_size: content.length,
        mime_type,
        chunk_count: chunks.length,
        metadata: { 
          processing_time: Date.now() - startTime,
          original_length: content.length,
          langchain_chunked: true
        }
      })
      .select()
      .single();

    if (docError) {
      if (docError.code === '23505') { // Unique constraint violation
        return res.status(409).json({ 
          error: 'Document already exists',
          file_id: file_id 
        });
      }
      throw docError;
    }

    if (!document) {
      throw new Error('Document insertion failed');
    }

    // Process chunks sequentially
    console.log(`🔄 Processing ${chunks.length} chunks...`);
    const chunkData = [];
    
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const chunkEmbedding = await generateEmbedding(chunk.content);
      chunkData.push({
        document_id: document.id,
        chunk_index: chunk.chunk_index,
        content: chunk.content,
        embedding: chunkEmbedding,
        token_count: chunk.token_count,
        start_char: chunk.start_char,
        end_char: chunk.end_char
      });
      
      if (i < chunks.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    }

    const { error: chunksError } = await supabase
      .from('rag_document_chunks')
      .insert(chunkData);

    if (chunksError) throw chunksError;

    const response = {
      success: true,
      document_id: document.id,
      file_id,
      filename,
      chunks: chunks.length,
      processing_time_ms: Date.now() - startTime,
      embedding_dimensions: 768,
      cost_estimate_usd: 0.000008 * chunks.length
    };

    console.log('✅ Upload successful:', response);
    res.json(response);

  } catch (error) {
    console.error('❌ Upload error:', error);
    res.status(500).json({ 
      error: 'Failed to process document', 
      details: error.message 
    });
  }
});

// LibreChat-compatible embed endpoint (with file upload)
app.post('/embed', upload.single('file'), async (req, res) => {
  try {
    const { file_id, entity_id, storage_metadata } = req.body;
    const file = req.file;

    if (!file_id || !file) {
      return res.status(400).json({ 
        error: 'Missing required fields: file_id and file' 
      });
    }

    console.log(`📄 LibreChat Embed: ${file.originalname} (${file.size} bytes)`);
    const startTime = Date.now();

    // Read file content
    const fs = require('fs');
    let content;
    
    try {
      // Handle text files
      if (file.mimetype.startsWith('text/') || 
          file.mimetype === 'application/json' ||
          file.originalname.match(/\.(md|txt|csv|log|py|js|ts|html|css|xml|yaml|yml)$/i)) {
        content = fs.readFileSync(file.path, 'utf8');
      } 
      // Handle PDF files
      else if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
        console.log('📄 Extracting text from PDF...');
        const dataBuffer = fs.readFileSync(file.path);
        const pdfData = await pdfParse(dataBuffer);
        content = pdfData.text;
        console.log(`📄 PDF text extracted: ${content.length} characters`);
        
        if (!content || content.trim().length < 10) {
          console.warn('⚠️ PDF text extraction yielded minimal content');
          content = `PDF Document: ${file.originalname}\nText extraction yielded minimal content. File may be image-based or encrypted.`;
        }
      } 
      else {
        // For other non-text files, use filename and basic metadata
        content = `File: ${file.originalname}\nType: ${file.mimetype}\nSize: ${file.size} bytes`;
      }
    } catch (error) {
      console.error('Error reading/parsing file:', error);
      content = `File: ${file.originalname} (content extraction failed: ${error.message})`;
    }

    // Skip very small content
    if (content.length < 10) {
      return res.status(400).json({ 
        error: 'File content too small to process' 
      });
    }

    // ✨ LANGCHAIN: Split into intelligent chunks
    const chunks = await chunkTextAdvanced(content, file.originalname);
    console.log(`📦 Split into ${chunks.length} chunks using LangChain`);

    // Create parent document with FULL content (embedding uses summary)
    console.log(`🔄 Generating summary embedding...`);
    const summaryText = content.substring(0, 2000);
    const summaryEmbedding = await generateEmbedding(summaryText);
    console.log(`✅ Summary embedding generated: ${summaryEmbedding.length} dimensions`);
    
    console.log(`💾 Inserting parent document into Supabase...`);
    const { data: document, error: docError} = await supabase
      .from('rag_documents')
      .insert({
        file_id,
        user_id: 'librechat-user',
        filename: file.originalname,
        content: content, // ✨ FIXED: Store FULL content, not just summary
        embedding: summaryEmbedding,
        file_size: file.size,
        mime_type: file.mimetype,
        chunk_count: chunks.length,
        metadata: { 
          processing_time: Date.now() - startTime,
          original_length: content.length,
          entity_id: entity_id || null,
          storage_metadata: storage_metadata ? JSON.parse(storage_metadata) : null,
          source: 'librechat',
          langchain_chunked: true
        }
      })
      .select()
      .single();
    
    if (docError) {
      console.log(`❌ Supabase error:`, docError);
      if (docError.code === '23505') { // Unique constraint violation
        return res.status(200).json({
          status: true,
          known_type: true,
          embedded: true,
          document_id: file_id,
          file_id,
          filename: file.originalname,
          message: 'Document already exists'
        });
      }
      throw docError;
    }
    
    if (!document) {
      throw new Error('Document insertion failed: No document returned');
    }
    
    console.log(`✅ Parent document inserted, ID: ${document.id}`);

    // ✨ Process chunks sequentially with PROGRESSIVE SAVING to avoid data loss
    console.log(`🔄 Generating embeddings for ${chunks.length} chunks...`);
    let successfulChunks = 0;
    let baseDelay = 2000; // Start with 2 seconds
    
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      try {
        console.log(`   Processing chunk ${i + 1}/${chunks.length}...`);
        const chunkEmbedding = await generateEmbedding(chunk.content);
        
        // Save chunk IMMEDIATELY to database (progressive save)
        const { error: chunkError } = await supabase
          .from('rag_document_chunks')
          .insert({
            document_id: document.id,
            chunk_index: chunk.chunk_index,
            content: chunk.content,
            embedding: chunkEmbedding,
            token_count: chunk.token_count,
            start_char: chunk.start_char,
            end_char: chunk.end_char
          });
        
        if (chunkError) {
          console.error(`   ⚠️ Chunk ${i + 1} save failed:`, chunkError.message);
          // Continue anyway - might be duplicate
        } else {
          successfulChunks++;
        }
        
        // Adaptive delay: increase if we're past halfway (likely hitting limits)
        const adaptiveDelay = i > chunks.length / 2 ? baseDelay * 1.5 : baseDelay;
        
        if (i < chunks.length - 1) {
          await new Promise(resolve => setTimeout(resolve, adaptiveDelay));
        }
      } catch (error) {
        console.error(`❌ Failed to process chunk ${i + 1}:`, error.message);
        console.log(`✅ Progress saved: ${successfulChunks}/${chunks.length} chunks stored before error`);
        throw error;
      }
    }

    console.log(`✅ Stored ${successfulChunks}/${chunks.length} chunks successfully`);

    // ✅ Track document processing in CompanyUsage collection
    try {
      const mongoose = require('mongoose');
      const MONGO_URI = process.env.MONGO_URI;
      
      if (MONGO_URI && !mongoose.connection.readyState) {
        await mongoose.connect(MONGO_URI);
      }
      
      if (mongoose.connection.readyState === 1) {
        const CompanyUsage = mongoose.model('CompanyUsage', new mongoose.Schema({}, { strict: false }));
        
        await CompanyUsage.create({
          userId: entity_id || 'librechat-user',
          sessionId: `rag-${Date.now()}`,
          businessUnit: 'Operations',
          userRole: 'employee',
          model: 'document-embedding',
          modelTier: 'standard',
          endpoint: '/rag/embed',
          requestTime: new Date(),
          success: true,
          cost: { 
            input: 0,
            output: 0,
            total: 0
          },
          tokensUsed: { 
            input: 0,
            output: 0,
            total: chunks.reduce((sum, c) => sum + c.token_count, 0)
          },
          latency: Date.now() - startTime,
          metadata: {
            documentId: document.id,
            fileName: file.originalname,
            fileSize: file.size,
            chunkCount: chunks.length,
            embeddingModel: 'voyage-3-large',
            embeddingDimensions: summaryEmbedding.length,
            action: 'rag-process',
            processingTime: Date.now() - startTime
          }
        });
        
        console.log('[Tracking] ✅ Document processing tracked in analytics');
      }
    } catch (trackError) {
      console.warn('[Tracking] Failed to track document:', trackError.message);
    }

    // Clean up uploaded file
    try {
      fs.unlinkSync(file.path);
    } catch (cleanupError) {
      console.warn('Warning: Could not clean up temp file:', cleanupError.message);
    }

    // LibreChat-compatible response format
    const response = {
      status: true,
      known_type: true,
      embedded: true,
      document_id: document.id,
      file_id,
      filename: file.originalname,
      processing_time_ms: Date.now() - startTime,
      embedding_dimensions: 768,
      chunks: chunks.length,
      metadata: {
        entity_id: entity_id || null,
        storage_metadata: storage_metadata ? JSON.parse(storage_metadata) : null,
        langchain_chunked: true
      }
    };

    console.log('✅ LibreChat Embed successful:', response);
    res.json(response);

  } catch (error) {
    console.error('❌ LibreChat Embed error:', error);
    res.status(500).json({ 
      error: 'Failed to embed document', 
      details: error.message 
    });
  }
});

// Search documents endpoint (simplified)
app.post('/search', async (req, res) => {
  try {
    const { query, user_id, match_count = 3 } = req.body;

    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }

    console.log(`🔍 Searching: "${query}"`);
    const startTime = Date.now();

    // Generate query embedding
    const queryEmbedding = await generateEmbedding(query);

    // Simple vector search (without using RPC for now)
    let sqlQuery = supabase
      .from('rag_documents')
      .select('id, file_id, filename, content, embedding')
      .limit(match_count);
    
    if (user_id) {
      sqlQuery = sqlQuery.eq('user_id', user_id);
    }

    const { data, error } = await sqlQuery;
    if (error) throw error;

    // Calculate similarities (simplified - not optimal for production)
    const results = data.map(doc => {
      // Simple dot product similarity (not cosine, but good for testing)
      let similarity = 0;
      if (doc.embedding && queryEmbedding) {
        const minLength = Math.min(doc.embedding.length, queryEmbedding.length);
        for (let i = 0; i < minLength; i++) {
          similarity += doc.embedding[i] * queryEmbedding[i];
        }
        similarity = similarity / minLength; // Normalize
      }
      
      return {
        document_id: doc.id,
        file_id: doc.file_id,
        filename: doc.filename,
        content: doc.content,
        similarity: Math.max(0, Math.min(1, similarity))
      };
    }).sort((a, b) => b.similarity - a.similarity);

    const response = {
      query,
      results: results.slice(0, match_count),
      total_results: results.length,
      processing_time_ms: Date.now() - startTime
    };

    console.log(`📊 Search completed: ${results.length} results`);
    res.json(response);

  } catch (error) {
    console.error('❌ Search error:', error);
    res.status(500).json({ 
      error: 'Search failed', 
      details: error.message 
    });
  }
});

// LibreChat-compatible query endpoint (✨ UPGRADED with chunk search)
app.post('/query', async (req, res) => {
  try {
    const { file_id, query, k = 4, entity_id } = req.body;

    if (!file_id || !query) {
      return res.status(400).json({ error: 'file_id and query are required' });
    }

    console.log(`🔍 LibreChat Query: "${query}" in file ${file_id} (k=${k})`);
    const startTime = Date.now();

    // Generate query embedding
    const queryEmbedding = await generateEmbedding(query);

    // ✨ UPGRADE: Search document chunks instead of whole document
    const { data: parentDoc, error: parentError } = await supabase
      .from('rag_documents')
      .select('id, filename, metadata')
      .eq('file_id', file_id)
      .single();

    if (parentError || !parentDoc) {
      console.log(`⚠️ No document found for file_id: ${file_id}`);
      return res.json([]); // LibreChat expects empty array if no results
    }

    // Search chunks for this document
    const { data: chunks, error: chunksError } = await supabase
      .from('rag_document_chunks')
      .select('id, content, embedding, chunk_index, token_count')
      .eq('document_id', parentDoc.id)
      .limit(k * 3); // Get more candidates for better results

    if (chunksError) throw chunksError;

    if (!chunks || chunks.length === 0) {
      console.log(`⚠️ No chunks found for document: ${parentDoc.id}`);
      return res.json([]);
    }

    // Calculate cosine similarity for each chunk
    const scoredChunks = chunks.map(chunk => {
      let similarity = 0;
      
      if (chunk.embedding && queryEmbedding && Array.isArray(chunk.embedding) && Array.isArray(queryEmbedding)) {
        const minLength = Math.min(chunk.embedding.length, queryEmbedding.length);
        let dotProduct = 0;
        let normA = 0;
        let normB = 0;
        
        for (let i = 0; i < minLength; i++) {
          const a = parseFloat(chunk.embedding[i]) || 0;
          const b = parseFloat(queryEmbedding[i]) || 0;
          dotProduct += a * b;
          normA += a * a;
          normB += b * b;
        }
        
        // Cosine similarity
        if (normA > 0 && normB > 0) {
          similarity = dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
        }
      }

      return {
        ...chunk,
        similarity: Math.max(0, Math.min(1, similarity))
      };
    });

    // Sort by similarity and take top K
    const topChunks = scoredChunks
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, k);

    // Convert to LibreChat expected format: [[docInfo, distance], ...]
    const results = topChunks.map(chunk => {
      const distance = Math.max(0, 1 - chunk.similarity);
      const docInfo = {
        page_content: chunk.content,
        metadata: {
          source: parentDoc.filename,
          file_id: file_id,
          document_id: parentDoc.id,
          chunk_index: chunk.chunk_index,
          similarity: chunk.similarity.toFixed(4),
          ...parentDoc.metadata
        }
      };
      return [docInfo, distance];
    });

    console.log(`✅ Query completed: ${results.length} chunks, avg similarity: ${
      (topChunks.reduce((sum, c) => sum + c.similarity, 0) / topChunks.length).toFixed(3)
    }`);
    
    res.json(results);

  } catch (error) {
    console.error('❌ LibreChat Query error:', error);
    res.status(500).json({ 
      error: 'Query failed', 
      details: error.message 
    });
  }
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('❌ Unhandled error:', error);
  res.status(500).json({
    error: 'Internal server error',
    details: error.message
  });
});

// Start server
const server = app.listen(PORT, () => {
  console.log(`
🚀 UNIAI RAG MVP Service Started Successfully!
📡 Server: http://localhost:${PORT}
🗄️ Database: ${process.env.SUPABASE_URL}
🤖 AI: Voyage AI (voyage-3-large, 1024 dims)
📊 Ready for testing and LibreChat integration!

🧪 Available endpoints:
   GET  /health          - Service health check
   GET  /test-supabase   - Test database connection  
   POST /test-embedding  - Test Voyage AI embeddings
   POST /upload          - Upload and process document
   POST /embed           - LibreChat-compatible file upload and embedding
   POST /query           - LibreChat-compatible document query for RAG
   POST /search          - Search documents
  `);
});

server.on('error', (error) => {
  console.error('❌ Server error:', error.message);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down gracefully...');
  server.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
});

module.exports = app;