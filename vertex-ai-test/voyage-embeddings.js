// ================================================================
// VOYAGE AI EMBEDDINGS - COMPLETE INTEGRATION GUIDE
// ================================================================
// Model: voyage-3-large (1024 dimensions)
// Free Tier: 200 MILLION tokens (100,000+ documents FREE)
// Rate Limit: 300 requests/min (60x better than Google)
// Quality Score: 72.8/100 MTEB (BEST in class)
// Cost After Free: $0.18 per million tokens
// ================================================================

const { VoyageAIClient } = require('voyageai');

// ================================================================
// CONFIGURATION
// ================================================================

const voyageClient = new VoyageAIClient({
  apiKey: process.env.VOYAGE_API_KEY || 'pa-hJyN93V6mfB6kk3lkF1hf2Xi5Nl0grJ7tLqb0pRi_Qm'
});

// Model selection
const VOYAGE_MODEL = 'voyage-3-large'; // 1024 dimensions, best quality
// Alternatives:
// - 'voyage-3.5-lite': 512 dims, fastest, $0.02/M tokens
// - 'voyage-code-3': 1024 dims, optimized for code

// ================================================================
// CORE EMBEDDING FUNCTIONS
// ================================================================

/**
 * Generate single embedding using Voyage AI
 * @param {string} text - Text to embed (max 32K tokens = ~120K chars)
 * @param {number} retries - Number of retry attempts
 * @returns {Promise<number[]>} - 1024-dimensional embedding vector
 */
async function generateEmbeddingVoyage(text, retries = 3) {
  // Voyage AI supports up to 32,000 tokens per request (vs Google's 3,000)
  const maxLength = 120000; // ~32K tokens
  const truncatedText = text.length > maxLength ? text.substring(0, maxLength) : text;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`[Voyage AI] Generating embedding (attempt ${attempt}/${retries})...`);
      
      const response = await voyageClient.embed({
        input: truncatedText,
        model: VOYAGE_MODEL,
        inputType: 'document' // 'document' for storage, 'query' for search
      });

      console.log(`[Voyage AI] ✅ Embedding generated (${response.data[0].embedding.length} dimensions)`);
      return response.data[0].embedding; // Array of 1024 floats

    } catch (error) {
      console.error(`[Voyage AI] ❌ Error on attempt ${attempt}:`, error.message);

      // Check for rate limit (429)
      const isRateLimit = error.response?.status === 429 || error.message.includes('rate limit');
      
      // Check for auth error (401)
      const isAuthError = error.response?.status === 401 || error.message.includes('unauthorized');
      
      if (isAuthError) {
        throw new Error('Voyage AI authentication failed. Check your API key.');
      }

      if (attempt === retries) {
        throw new Error(`Voyage AI embedding failed after ${retries} attempts: ${error.message}`);
      }

      // Exponential backoff: 2s, 4s, 8s (rate limits are rare with 300/min)
      const backoffTime = isRateLimit ? 2000 * attempt : 1000 * attempt;
      console.log(`[Voyage AI] Retrying in ${backoffTime}ms...`);
      await new Promise(resolve => setTimeout(resolve, backoffTime));
    }
  }
}

/**
 * Generate batch embeddings (up to 128 texts per request)
 * Voyage AI batch processing: 10x faster than sequential
 * @param {string[]} texts - Array of texts to embed
 * @param {string} inputType - 'document' or 'query'
 * @returns {Promise<number[][]>} - Array of 1024-dim embeddings
 */
async function generateBatchEmbeddingsVoyage(texts, inputType = 'document') {
  const BATCH_SIZE = 128; // Voyage AI supports up to 128 texts per call
  const batches = [];
  
  // Split into batches of 128
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    batches.push(texts.slice(i, i + BATCH_SIZE));
  }

  console.log(`[Voyage AI Batch] Processing ${texts.length} texts in ${batches.length} batches...`);

  const allEmbeddings = [];
  
  for (let i = 0; i < batches.length; i++) {
    const batch = batches[i];
    console.log(`[Voyage AI Batch] Processing batch ${i + 1}/${batches.length} (${batch.length} texts)...`);

    try {
      // Truncate each text to max length
      const truncatedBatch = batch.map(text => 
        text.length > 120000 ? text.substring(0, 120000) : text
      );

      const response = await voyageClient.embed({
        input: truncatedBatch,
        model: VOYAGE_MODEL,
        inputType: inputType
      });

      const batchEmbeddings = response.data.map(item => item.embedding);
      allEmbeddings.push(...batchEmbeddings);

      console.log(`[Voyage AI Batch] ✅ Batch ${i + 1} complete (${batchEmbeddings.length} embeddings)`);

      // Small delay between batches (conservative, probably not needed)
      if (i < batches.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 200));
      }

    } catch (error) {
      console.error(`[Voyage AI Batch] ❌ Batch ${i + 1} failed:`, error.message);
      throw error;
    }
  }

  console.log(`[Voyage AI Batch] ✅ All batches complete (${allEmbeddings.length} total embeddings)`);
  return allEmbeddings;
}

// ================================================================
// DROP-IN REPLACEMENT FOR rag-service-fixed.js
// ================================================================

/**
 * Replace your existing generateEmbedding() function with this:
 * 
 * // OLD (Google Vertex AI):
 * async function generateEmbedding(text, retries = 3) {
 *   const request = { content: text.substring(0, 3000) };
 *   const [response] = await predictionServiceClient.predict({...});
 *   return response.predictions[0].embeddings.values;
 * }
 * 
 * // NEW (Voyage AI):
 * async function generateEmbedding(text, retries = 3) {
 *   return await generateEmbeddingVoyage(text, retries);
 * }
 */

// ================================================================
// USAGE TRACKING & COST ESTIMATION
// ================================================================

/**
 * Track Voyage AI usage and estimate costs
 */
class VoyageUsageTracker {
  constructor() {
    this.totalTokens = 0;
    this.totalRequests = 0;
    this.freeTokensRemaining = 200_000_000; // 200M free tokens
  }

  /**
   * Estimate tokens in text (rough approximation)
   * @param {string} text 
   * @returns {number} - Estimated token count
   */
  estimateTokens(text) {
    // Rough estimate: 1 token ≈ 4 characters
    return Math.ceil(text.length / 4);
  }

  /**
   * Track a single embedding request
   * @param {string} text 
   */
  trackRequest(text) {
    const tokens = this.estimateTokens(text);
    this.totalTokens += tokens;
    this.totalRequests += 1;

    if (this.freeTokensRemaining > 0) {
      this.freeTokensRemaining = Math.max(0, this.freeTokensRemaining - tokens);
    }
  }

  /**
   * Get usage summary
   * @returns {object} - Usage statistics
   */
  getSummary() {
    const costPerMillion = 0.18;
    const tokensOverFree = Math.max(0, this.totalTokens - 200_000_000);
    const costUSD = (tokensOverFree / 1_000_000) * costPerMillion;

    return {
      totalRequests: this.totalRequests,
      totalTokens: this.totalTokens,
      freeTokensUsed: Math.min(this.totalTokens, 200_000_000),
      freeTokensRemaining: this.freeTokensRemaining,
      paidTokensUsed: tokensOverFree,
      estimatedCostUSD: costUSD.toFixed(4),
      documentsProcessed: Math.floor(this.totalTokens / 2000), // Avg 2K tokens/doc
      documentsRemainingFree: Math.floor(this.freeTokensRemaining / 2000)
    };
  }

  /**
   * Print usage report
   */
  printReport() {
    const summary = this.getSummary();
    console.log('\n========================================');
    console.log('📊 VOYAGE AI USAGE REPORT');
    console.log('========================================');
    console.log(`Total Requests:        ${summary.totalRequests.toLocaleString()}`);
    console.log(`Total Tokens:          ${summary.totalTokens.toLocaleString()}`);
    console.log(`Documents Processed:   ${summary.documentsProcessed.toLocaleString()}`);
    console.log('');
    console.log('💰 FREE TIER STATUS:');
    console.log(`Free Tokens Used:      ${summary.freeTokensUsed.toLocaleString()} / 200,000,000`);
    console.log(`Free Tokens Remaining: ${summary.freeTokensRemaining.toLocaleString()}`);
    console.log(`Documents Remaining:   ~${summary.documentsRemainingFree.toLocaleString()}`);
    console.log('');
    console.log('💵 PAID USAGE:');
    console.log(`Paid Tokens Used:      ${summary.paidTokensUsed.toLocaleString()}`);
    console.log(`Estimated Cost:        $${summary.estimatedCostUSD}`);
    console.log('========================================\n');
  }
}

// Global usage tracker
const usageTracker = new VoyageUsageTracker();

// ================================================================
// MIGRATION STEPS FROM GOOGLE VERTEX AI
// ================================================================

/*
STEP 1: INSTALL VOYAGE AI SDK
------------------------------
npm install --save voyageai

STEP 2: UPDATE ENVIRONMENT VARIABLES
-------------------------------------
Add to your .env file:
VOYAGE_API_KEY=pa-hJyN93V6mfB6kk3lkF1hf2Xi5Nl0grJ7tLqb0pRi_Qm

STEP 3: UPDATE DATABASE SCHEMA (768 → 1024 dimensions)
-------------------------------------------------------
Run this SQL in Supabase SQL Editor:

-- Update vector dimensions
ALTER TABLE rag_documents ALTER COLUMN embedding TYPE vector(1024);
ALTER TABLE rag_document_chunks ALTER COLUMN embedding TYPE vector(1024);

-- Drop old indexes (they're tied to 768 dimensions)
DROP INDEX IF EXISTS idx_rag_documents_embedding_ivfflat;
DROP INDEX IF EXISTS idx_rag_chunks_embedding_ivfflat;

-- Create new indexes for 1024 dimensions
CREATE INDEX idx_rag_documents_embedding_ivfflat
ON rag_documents USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

CREATE INDEX idx_rag_chunks_embedding_ivfflat
ON rag_document_chunks USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

-- Update search functions
DROP FUNCTION IF EXISTS search_documents_advanced(vector, text, double precision, int, jsonb);
DROP FUNCTION IF EXISTS search_chunks_advanced(vector, text, double precision, int, text);
DROP FUNCTION IF EXISTS hybrid_search(text, vector, text, int, double precision, double precision);

CREATE FUNCTION search_documents_advanced(
    query_embedding vector(1024),  -- Changed from 768
    filter_user_id text DEFAULT NULL,
    match_threshold double precision DEFAULT 0.5,
    match_count int DEFAULT 10,
    filter_metadata jsonb DEFAULT NULL
)
RETURNS TABLE (
    document_id uuid,
    file_id varchar,
    filename varchar,
    content text,
    similarity double precision,
    metadata jsonb,
    created_at timestamptz
)
LANGUAGE sql STABLE
AS $$
    SELECT
        id as document_id,
        rag_documents.file_id,
        rag_documents.filename,
        rag_documents.content,
        1 - (embedding <=> query_embedding) as similarity,
        rag_documents.metadata,
        rag_documents.created_at
    FROM rag_documents
    WHERE 
        (filter_user_id IS NULL OR user_id = filter_user_id)
        AND embedding IS NOT NULL
        AND (embedding <=> query_embedding) < (1 - match_threshold)
        AND processing_status = 'completed'
        AND (filter_metadata IS NULL OR rag_documents.metadata @> filter_metadata)
    ORDER BY embedding <=> query_embedding
    LIMIT match_count;
$$;

CREATE FUNCTION search_chunks_advanced(
    query_embedding vector(1024),  -- Changed from 768
    filter_user_id text DEFAULT NULL,
    match_threshold double precision DEFAULT 0.5,
    match_count int DEFAULT 20,
    filter_file_id text DEFAULT NULL
)
RETURNS TABLE (
    chunk_id uuid,
    document_id uuid,
    file_id varchar,
    filename varchar,
    chunk_content text,
    chunk_index int,
    similarity double precision,
    token_count int
)
LANGUAGE sql STABLE
AS $$
    SELECT
        c.id as chunk_id,
        d.id as document_id,
        d.file_id,
        d.filename,
        c.content as chunk_content,
        c.chunk_index,
        1 - (c.embedding <=> query_embedding) as similarity,
        c.token_count
    FROM rag_document_chunks c
    JOIN rag_documents d ON c.document_id = d.id
    WHERE 
        (filter_user_id IS NULL OR d.user_id = filter_user_id)
        AND (filter_file_id IS NULL OR d.file_id = filter_file_id)
        AND c.embedding IS NOT NULL
        AND (c.embedding <=> query_embedding) < (1 - match_threshold)
        AND d.processing_status = 'completed'
    ORDER BY c.embedding <=> query_embedding
    LIMIT match_count;
$$;

CREATE FUNCTION hybrid_search(
    query_text text,
    query_embedding vector(1024),  -- Changed from 768
    filter_user_id text DEFAULT NULL,
    match_count int DEFAULT 10,
    vector_weight double precision DEFAULT 0.7,
    fulltext_weight double precision DEFAULT 0.3
)
RETURNS TABLE (
    chunk_id uuid,
    document_id uuid,
    filename varchar,
    chunk_content text,
    chunk_index int,
    combined_score double precision,
    vector_similarity double precision,
    fulltext_rank double precision
)
LANGUAGE plpgsql STABLE
AS $$
BEGIN
    RETURN QUERY
    WITH vector_results AS (
        SELECT
            c.id,
            c.document_id,
            d.filename,
            c.content,
            c.chunk_index,
            (1 - (c.embedding <=> query_embedding)) as similarity
        FROM rag_document_chunks c
        JOIN rag_documents d ON c.document_id = d.id
        WHERE 
            (filter_user_id IS NULL OR d.user_id = filter_user_id)
            AND d.processing_status = 'completed'
            AND c.embedding IS NOT NULL
        ORDER BY c.embedding <=> query_embedding
        LIMIT match_count * 2
    ),
    fulltext_results AS (
        SELECT
            c.id,
            c.document_id,
            d.filename,
            c.content,
            c.chunk_index,
            ts_rank(
                to_tsvector('english'::regconfig, c.content),
                websearch_to_tsquery('english'::regconfig, query_text)
            )::double precision as rank
        FROM rag_document_chunks c
        JOIN rag_documents d ON c.document_id = d.id
        WHERE 
            (filter_user_id IS NULL OR d.user_id = filter_user_id)
            AND to_tsvector('english'::regconfig, c.content) @@ websearch_to_tsquery('english'::regconfig, query_text)
            AND d.processing_status = 'completed'
        ORDER BY rank DESC
        LIMIT match_count * 2
    )
    SELECT
        COALESCE(v.id, f.id) as chunk_id,
        COALESCE(v.document_id, f.document_id) as document_id,
        COALESCE(v.filename, f.filename) as filename,
        COALESCE(v.content, f.content) as chunk_content,
        COALESCE(v.chunk_index, f.chunk_index) as chunk_index,
        (COALESCE(v.similarity, 0) * vector_weight + COALESCE(f.rank, 0) * fulltext_weight) as combined_score,
        COALESCE(v.similarity, 0) as vector_similarity,
        COALESCE(f.rank, 0) as fulltext_rank
    FROM vector_results v
    FULL OUTER JOIN fulltext_results f ON v.id = f.id
    ORDER BY combined_score DESC
    LIMIT match_count;
END;
$$;

STEP 4: UPDATE rag-service-fixed.js
------------------------------------
Replace the generateEmbedding() function:

// At the top of the file, add:
const { VoyageAIClient } = require('voyageai');
const voyageClient = new VoyageAIClient({
  apiKey: process.env.VOYAGE_API_KEY
});

// Replace the old generateEmbedding function (lines ~115-185) with:
async function generateEmbedding(text, retries = 3) {
  const maxLength = 120000; // Voyage supports 32K tokens
  const truncatedText = text.length > maxLength ? text.substring(0, maxLength) : text;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await voyageClient.embed({
        input: truncatedText,
        model: 'voyage-3-large',
        inputType: 'document'
      });
      return response.data[0].embedding; // 1024 dimensions
    } catch (error) {
      if (attempt === retries) throw error;
      const backoffTime = error.response?.status === 429 ? 2000 * attempt : 1000 * attempt;
      await new Promise(resolve => setTimeout(resolve, backoffTime));
    }
  }
}

STEP 5: TEST THE MIGRATION
---------------------------
1. Start the service:
   cd "C:\Users\manth\Downloads\University AI\LibreChat\vertex-ai-test"
   node rag-service-fixed.js

2. Upload a test document through LibreChat

3. Check the logs - you should see:
   [Voyage AI] Generating embedding (attempt 1/3)...
   [Voyage AI] ✅ Embedding generated (1024 dimensions)

4. Verify in database:
   SELECT 
     filename, 
     chunk_count, 
     array_length(embedding, 1) as dimensions,
     created_at
   FROM rag_documents
   ORDER BY created_at DESC
   LIMIT 5;
   
   -- Should show dimensions = 1024

STEP 6: CLEAN UP OLD DATA (OPTIONAL)
-------------------------------------
If you want to remove old 768-dim embeddings:

DELETE FROM rag_documents WHERE embedding IS NOT NULL;
-- This will cascade and delete all chunks too

Then re-upload your documents with Voyage AI.
*/

// ================================================================
// COMPARISON: VOYAGE AI vs GOOGLE VERTEX AI
// ================================================================

/*
┌─────────────────────┬──────────────────┬──────────────────┐
│ Feature             │ Google Vertex AI │ Voyage AI        │
├─────────────────────┼──────────────────┼──────────────────┤
│ Dimensions          │ 768              │ 1024             │
│ Rate Limit          │ 5/min (FREE)     │ 300/min          │
│ Speed Improvement   │ 1x (baseline)    │ 60x FASTER       │
│ Free Tokens         │ None             │ 200 MILLION      │
│ Max Context         │ 3,000 tokens     │ 32,000 tokens    │
│ Batch Size          │ 1 (no batching)  │ 128 texts/call   │
│ Quality (MTEB)      │ 60.5/100         │ 72.8/100         │
│ Cost (after free)   │ $0.025/M tokens  │ $0.18/M tokens   │
│ Enterprise Support  │ Yes ($$$$)       │ Yes ($)          │
│ Quota Increase      │ DENIED for free  │ Not needed       │
└─────────────────────┴──────────────────┴──────────────────┘

TIME COMPARISON for 10,000 documents:
- Google (5/min):    33 hours (with retries: 50+ hours)
- Voyage (300/min):  33 minutes (60x faster!)

COST COMPARISON for 10,000 docs (20M tokens):
- Google:  $0.50 (IF quota approved, which it's not)
- Voyage:  $0 (under 200M free tier)

QUALITY COMPARISON (MTEB Benchmark):
- Google:  60.5/100 (decent)
- Voyage:  72.8/100 (20% better accuracy)
*/

// ================================================================
// EXPORTS
// ================================================================

module.exports = {
  generateEmbeddingVoyage,
  generateBatchEmbeddingsVoyage,
  VoyageUsageTracker,
  usageTracker,
  VOYAGE_MODEL
};

// ================================================================
// QUICK START EXAMPLE
// ================================================================

if (require.main === module) {
  // Test the integration
  (async () => {
    console.log('🚀 Testing Voyage AI integration...\n');

    try {
      // Test 1: Single embedding
      const testText = 'This is a test document for Voyage AI embeddings.';
      console.log('Test 1: Single embedding generation...');
      const embedding = await generateEmbeddingVoyage(testText);
      console.log(`✅ Generated ${embedding.length}-dimensional embedding\n`);

      // Test 2: Batch embeddings
      const testTexts = [
        'First document about artificial intelligence.',
        'Second document about machine learning.',
        'Third document about natural language processing.'
      ];
      console.log('Test 2: Batch embedding generation...');
      const batchEmbeddings = await generateBatchEmbeddingsVoyage(testTexts);
      console.log(`✅ Generated ${batchEmbeddings.length} embeddings in batch\n`);

      // Test 3: Usage tracking
      testTexts.forEach(text => usageTracker.trackRequest(text));
      usageTracker.printReport();

      console.log('✅ All tests passed! Voyage AI is ready to use.');
      console.log('\n📚 Next steps:');
      console.log('1. Update your .env file with VOYAGE_API_KEY');
      console.log('2. Run the SQL migration to update vector dimensions');
      console.log('3. Update rag-service-fixed.js with the new generateEmbedding function');
      console.log('4. Test with a real document upload\n');

    } catch (error) {
      console.error('❌ Test failed:', error.message);
      console.log('\n🔍 Troubleshooting:');
      console.log('1. Check your API key is correct');
      console.log('2. Verify you have internet connection');
      console.log('3. Check Voyage AI status: https://status.voyageai.com/');
    }
  })();
}
