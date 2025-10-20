require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const jwt = require('jsonwebtoken');
const https = require('https');
const http = require('http');
const crypto = require('crypto');

const app = express();
const PORT = process.env.RAG_SERVICE_PORT || 3081;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

// Google Cloud credentials
const PROJECT_ID = process.env.GOOGLE_PROJECT_ID;
const LOCATION = process.env.GOOGLE_LOCATION || 'us-central1';
const SERVICE_ACCOUNT_KEY = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;

// LibreChat tracking integration
const LIBRECHAT_API_URL = process.env.LIBRECHAT_API_URL || 'http://localhost:3080';
const ENABLE_USAGE_TRACKING = process.env.ENABLE_RAG_USAGE_TRACKING !== 'false'; // Default: enabled

// Generate JWT for Google Cloud authentication
function generateGoogleAuthToken() {
  const serviceAccount = JSON.parse(SERVICE_ACCOUNT_KEY);
  
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: serviceAccount.client_email,
    aud: 'https://oauth2.googleapis.com/token',
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    iat: now,
    exp: now + 3600 // 1 hour
  };
  
  return jwt.sign(payload, serviceAccount.private_key, { algorithm: 'RS256' });
}

// Get Google Cloud access token
async function getAccessToken() {
  const jwtToken = generateGoogleAuthToken();
  
  return new Promise((resolve, reject) => {
    const postData = `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwtToken}`;
    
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
          resolve(response.access_token);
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

/**
 * Track embedding usage in LibreChat CompanyUsage collection
 * @param {Object} params - Tracking parameters
 */
async function trackEmbeddingUsage({ user_id, operation, text_length, embedding_count, cost }) {
  if (!ENABLE_USAGE_TRACKING) {
    return;
  }

  try {
    const trackingData = {
      userId: user_id,
      sessionId: `rag_${Date.now()}`,
      model: 'text-embedding-004',
      endpoint: 'Google Vertex AI',
      endpointType: 'embedding',
      tokensUsed: {
        input: Math.ceil(text_length / 4), // Rough estimate: 4 chars per token
        output: 0,
        total: Math.ceil(text_length / 4)
      },
      cost: {
        input: cost,
        output: 0,
        total: cost
      },
      modelTier: 'tool',
      requestTime: new Date(),
      responseTime: new Date(),
      latency: 0,
      success: true,
      requestPath: `/rag/${operation}`,
      requestType: 'embedding',
      metadata: {
        operation: operation,
        embedding_count: embedding_count,
        text_length: text_length
      }
    };

    // Call LibreChat tracking endpoint
    const postData = JSON.stringify(trackingData);
    const url = new URL(`${LIBRECHAT_API_URL}/api/internal/track-rag-usage`);

    const options = {
      hostname: url.hostname,
      port: url.port || 3080,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData),
        'X-RAG-Service': 'vertex-ai-embeddings'
      }
    };

    const protocol = url.protocol === 'https:' ? https : http;

    const req = protocol.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        if (res.statusCode === 200 || res.statusCode === 201) {
          console.log(`✅ [RAG Tracking] Logged ${operation}: ${embedding_count} embeddings, $${cost.toFixed(6)}`);
        } else {
          console.warn(`⚠️ [RAG Tracking] Failed to log (${res.statusCode}):`, data);
        }
      });
    });

    req.on('error', (error) => {
      console.error('❌ [RAG Tracking] Error:', error.message);
    });

    req.write(postData);
    req.end();

  } catch (error) {
    console.error('❌ [RAG Tracking] Exception:', error.message);
  }
}

// Generate embeddings using Google Vertex AI
async function generateEmbedding(text) {
  const accessToken = await getAccessToken();
  
  const requestBody = {
    instances: [{ content: text }]
  };
  
  return new Promise((resolve, reject) => {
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
          if (response.predictions && response.predictions.length > 0) {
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
}

// Chunk text for large documents
function chunkText(text, maxChunkSize = 8000, overlap = 200) {
  const chunks = [];
  let start = 0;
  
  while (start < text.length) {
    let end = Math.min(start + maxChunkSize, text.length);
    
    // Try to break at word boundary if not at end
    if (end < text.length) {
      const lastSpace = text.lastIndexOf(' ', end);
      if (lastSpace > start + maxChunkSize * 0.8) {
        end = lastSpace;
      }
    }
    
    chunks.push({
      content: text.slice(start, end).trim(),
      start_char: start,
      end_char: end
    });
    
    start = Math.max(end - overlap, start + 1);
    if (start >= text.length) break;
  }
  
  return chunks;
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    service: 'UNIAI RAG MVP',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Upload and process document endpoint
app.post('/upload', async (req, res) => {
  try {
    const { 
      file_id, 
      user_id, 
      filename, 
      content, 
      mime_type = 'text/plain',
      file_size 
    } = req.body;

    if (!file_id || !user_id || !filename || !content) {
      return res.status(400).json({ 
        error: 'Missing required fields: file_id, user_id, filename, content' 
      });
    }

    console.log(`📄 Processing document: ${filename} for user: ${user_id}`);
    const startTime = Date.now();

    // Check if document already exists
    const { data: existingDoc } = await supabase
      .from('rag_documents')
      .select('id')
      .eq('file_id', file_id)
      .single();

    if (existingDoc) {
      return res.status(409).json({ 
        error: 'Document already exists',
        document_id: existingDoc.id 
      });
    }

    // Determine if we need chunking (for documents > 7000 chars)
    const needsChunking = content.length > 7000;
    let documentEmbedding = null;
    let chunks = [];

    if (needsChunking) {
      // Process in chunks for large documents
      chunks = chunkText(content);
      console.log(`📚 Document chunked into ${chunks.length} pieces`);
      
      // Use first chunk for document-level embedding
      documentEmbedding = await generateEmbedding(chunks[0].content);
    } else {
      // Single embedding for small documents
      documentEmbedding = await generateEmbedding(content);
    }

    // Insert main document record
    const { data: document, error: docError } = await supabase
      .from('rag_documents')
      .insert({
        file_id,
        user_id,
        filename,
        content: needsChunking ? content.slice(0, 1000) + '...' : content, // Truncate for storage
        embedding: documentEmbedding,
        file_size,
        mime_type,
        chunk_count: needsChunking ? chunks.length : 1,
        metadata: { 
          processing_time: Date.now() - startTime,
          chunked: needsChunking,
          original_length: content.length
        }
      })
      .select()
      .single();

    if (docError) throw docError;

    // Calculate total embeddings generated and cost
    const totalEmbeddings = needsChunking ? chunks.length : 1;
    const totalTextLength = needsChunking
      ? chunks.reduce((sum, chunk) => sum + chunk.content.length, 0)
      : content.length;

    // Vertex AI text-embedding-004 pricing: $0.000025 per 1K characters
    const embeddingCost = (totalTextLength / 1000) * 0.000025;

    // Track embedding usage in LibreChat
    setImmediate(() => {
      trackEmbeddingUsage({
        user_id,
        operation: 'file_upload',
        text_length: totalTextLength,
        embedding_count: totalEmbeddings,
        cost: embeddingCost
      }).catch(err => console.error('Tracking error:', err));
    });

    // Process chunks if needed
    if (needsChunking) {
      const chunkPromises = chunks.map(async (chunk, index) => {
        const chunkEmbedding = index === 0 ? documentEmbedding : await generateEmbedding(chunk.content);

        return {
          document_id: document.id,
          chunk_index: index,
          content: chunk.content,
          embedding: chunkEmbedding,
          token_count: Math.ceil(chunk.content.length / 4), // Rough estimate
          start_char: chunk.start_char,
          end_char: chunk.end_char
        };
      });

      const chunksData = await Promise.all(chunkPromises);
      
      const { error: chunksError } = await supabase
        .from('rag_document_chunks')
        .insert(chunksData);

      if (chunksError) throw chunksError;
    }

    // Log analytics
    await supabase.from('rag_analytics').insert({
      user_id,
      action: 'upload',
      file_id,
      results_count: needsChunking ? chunks.length : 1,
      processing_time_ms: Date.now() - startTime
    });

    const response = {
      success: true,
      document_id: document.id,
      file_id,
      filename,
      chunks_created: needsChunking ? chunks.length : 1,
      processing_time_ms: Date.now() - startTime,
      embedding_dimensions: documentEmbedding.length
    };

    console.log(`✅ Document processed successfully:`, response);
    res.json(response);

  } catch (error) {
    console.error('❌ Upload error:', error);
    res.status(500).json({ 
      error: 'Failed to process document', 
      details: error.message 
    });
  }
});

// Search documents endpoint
app.post('/search', async (req, res) => {
  try {
    const { 
      query, 
      user_id, 
      match_threshold = 0.7, 
      match_count = 5,
      search_chunks = true 
    } = req.body;

    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }

    console.log(`🔍 Searching for: "${query}" (user: ${user_id || 'all'})`);
    const startTime = Date.now();

    // Generate query embedding
    const queryEmbedding = await generateEmbedding(query);

    // Track search embedding usage in LibreChat
    const searchCost = (query.length / 1000) * 0.000025; // $0.000025 per 1K chars
    setImmediate(() => {
      trackEmbeddingUsage({
        user_id: user_id || 'anonymous',
        operation: 'search',
        text_length: query.length,
        embedding_count: 1,
        cost: searchCost
      }).catch(err => console.error('Tracking error:', err));
    });

    let results;
    if (search_chunks) {
      // Search in document chunks for more granular results
      const { data, error } = await supabase.rpc('search_document_chunks', {
        query_embedding: queryEmbedding,
        match_threshold,
        match_count,
        filter_user_id: user_id
      });

      if (error) throw error;
      results = data || [];
    } else {
      // Search full documents
      const { data, error } = await supabase.rpc('search_documents', {
        query_embedding: queryEmbedding,
        match_threshold,
        match_count,
        filter_user_id: user_id
      });

      if (error) throw error;
      results = data || [];
    }

    // Log analytics
    await supabase.from('rag_analytics').insert({
      user_id: user_id || 'anonymous',
      action: 'search',
      query_text: query,
      results_count: results.length,
      processing_time_ms: Date.now() - startTime
    });

    const response = {
      query,
      results,
      total_results: results.length,
      processing_time_ms: Date.now() - startTime,
      search_type: search_chunks ? 'chunks' : 'documents'
    };

    console.log(`📊 Search completed: ${results.length} results in ${Date.now() - startTime}ms`);
    res.json(response);

  } catch (error) {
    console.error('❌ Search error:', error);
    res.status(500).json({ 
      error: 'Search failed', 
      details: error.message 
    });
  }
});

// Get user documents endpoint
app.get('/documents/:user_id', async (req, res) => {
  try {
    const { user_id } = req.params;
    const { limit = 20, offset = 0 } = req.query;

    const { data, error } = await supabase
      .from('rag_documents')
      .select('id, file_id, filename, file_size, mime_type, chunk_count, created_at, metadata')
      .eq('user_id', user_id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    res.json({
      documents: data || [],
      total: data?.length || 0
    });

  } catch (error) {
    console.error('❌ Documents list error:', error);
    res.status(500).json({ 
      error: 'Failed to fetch documents', 
      details: error.message 
    });
  }
});

// Delete document endpoint
app.delete('/documents/:file_id', async (req, res) => {
  try {
    const { file_id } = req.params;
    const { user_id } = req.body;

    if (!user_id) {
      return res.status(400).json({ error: 'user_id is required' });
    }

    // Delete document (chunks will be cascade deleted)
    const { data, error } = await supabase
      .from('rag_documents')
      .delete()
      .eq('file_id', file_id)
      .eq('user_id', user_id)
      .select();

    if (error) throw error;

    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    // Log analytics
    await supabase.from('rag_analytics').insert({
      user_id,
      action: 'delete',
      file_id,
      results_count: 1,
      processing_time_ms: 0
    });

    res.json({ 
      success: true, 
      message: 'Document deleted successfully',
      deleted_document: data[0]
    });

  } catch (error) {
    console.error('❌ Delete error:', error);
    res.status(500).json({ 
      error: 'Failed to delete document', 
      details: error.message 
    });
  }
});

// Analytics endpoint
app.get('/analytics/:user_id', async (req, res) => {
  try {
    const { user_id } = req.params;
    const { days = 30 } = req.query;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const { data, error } = await supabase
      .from('rag_analytics')
      .select('action, created_at, processing_time_ms')
      .eq('user_id', user_id)
      .gte('created_at', startDate.toISOString())
      .order('created_at', { ascending: false });

    if (error) throw error;

    const analytics = {
      total_operations: data?.length || 0,
      uploads: data?.filter(d => d.action === 'upload').length || 0,
      searches: data?.filter(d => d.action === 'search').length || 0,
      deletes: data?.filter(d => d.action === 'delete').length || 0,
      avg_processing_time: data?.length > 0 
        ? Math.round(data.reduce((sum, d) => sum + (d.processing_time_ms || 0), 0) / data.length)
        : 0
    };

    res.json(analytics);

  } catch (error) {
    console.error('❌ Analytics error:', error);
    res.status(500).json({ 
      error: 'Failed to fetch analytics', 
      details: error.message 
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`
🚀 UNIAI RAG MVP Service Started!
📡 Server: http://localhost:${PORT}
🗄️ Database: ${supabaseUrl}
🤖 AI: Google Vertex AI (text-embedding-004)
📊 Ready for LibreChat integration!
  `);
});

module.exports = app;