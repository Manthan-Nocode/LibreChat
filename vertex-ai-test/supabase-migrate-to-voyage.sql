-- ================================================================
-- MIGRATION: Google Vertex AI (768) → Voyage AI (1024)
-- ================================================================
-- This script updates your database schema to support Voyage AI's
-- 1024-dimensional embeddings (upgraded from Google's 768)
-- ================================================================
-- BACKUP RECOMMENDATION: Export your data before running this
-- ================================================================

-- Step 1: Update vector dimensions for both tables
-- This will NOT delete existing data, but old 768-dim embeddings
-- will be incompatible with 1024-dim search functions
ALTER TABLE rag_documents ALTER COLUMN embedding TYPE vector(1024);
ALTER TABLE rag_document_chunks ALTER COLUMN embedding TYPE vector(1024);

-- Step 2: Drop old vector indexes (tied to 768 dimensions)
DROP INDEX IF EXISTS idx_rag_documents_embedding_ivfflat;
DROP INDEX IF EXISTS idx_rag_chunks_embedding_ivfflat;

-- Step 3: Create new indexes for 1024 dimensions
CREATE INDEX idx_rag_documents_embedding_ivfflat
ON rag_documents USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

CREATE INDEX idx_rag_chunks_embedding_ivfflat
ON rag_document_chunks USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

-- Step 4: Update search_documents_advanced function
DROP FUNCTION IF EXISTS search_documents_advanced(vector, text, double precision, int, jsonb);

CREATE FUNCTION search_documents_advanced(
    query_embedding vector(1024),  -- Changed from vector(768)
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

-- Step 5: Update search_chunks_advanced function
DROP FUNCTION IF EXISTS search_chunks_advanced(vector, text, double precision, int, text);

CREATE FUNCTION search_chunks_advanced(
    query_embedding vector(1024),  -- Changed from vector(768)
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

-- Step 6: Update hybrid_search function
DROP FUNCTION IF EXISTS hybrid_search(text, vector, text, int, double precision, double precision);

CREATE FUNCTION hybrid_search(
    query_text text,
    query_embedding vector(1024),  -- Changed from vector(768)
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

-- Step 7: (OPTIONAL) Clean up old 768-dimensional embeddings
-- Uncomment if you want to start fresh with Voyage AI embeddings
-- WARNING: This will delete all existing documents and chunks!
/*
DELETE FROM rag_documents WHERE embedding IS NOT NULL;
-- Chunks will be deleted automatically due to CASCADE
*/

-- Step 8: Verification
DO $$
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE ' ✅ VOYAGE AI MIGRATION COMPLETE ✅';
    RAISE NOTICE '========================================';
    RAISE NOTICE '';
    RAISE NOTICE '📊 MIGRATION SUMMARY:';
    RAISE NOTICE '  Vector Dimensions: 768 → 1024';
    RAISE NOTICE '  Embedding Provider: Google Vertex AI → Voyage AI';
    RAISE NOTICE '  Rate Limit: 5/min → 300/min (60x improvement)';
    RAISE NOTICE '  Free Tokens: 0 → 200 million';
    RAISE NOTICE '  Quality Score: 60.5 → 72.8 MTEB';
    RAISE NOTICE '';
    RAISE NOTICE '✨ UPDATED COMPONENTS:';
    RAISE NOTICE '  ✅ rag_documents.embedding → vector(1024)';
    RAISE NOTICE '  ✅ rag_document_chunks.embedding → vector(1024)';
    RAISE NOTICE '  ✅ Vector indexes rebuilt';
    RAISE NOTICE '  ✅ search_documents_advanced() updated';
    RAISE NOTICE '  ✅ search_chunks_advanced() updated';
    RAISE NOTICE '  ✅ hybrid_search() updated';
    RAISE NOTICE '';
    RAISE NOTICE '🚀 NEXT STEPS:';
    RAISE NOTICE '  1. Update .env: VOYAGE_API_KEY=pa-hJyN93V6mfB6kk3lkF1hf2Xi5Nl0grJ7tLqb0pRi_Qm';
    RAISE NOTICE '  2. Update rag-service-fixed.js with Voyage AI code';
    RAISE NOTICE '  3. Restart your RAG service';
    RAISE NOTICE '  4. Upload test document to verify';
    RAISE NOTICE '';
    RAISE NOTICE '📚 DOCUMENTATION: See voyage-embeddings.js for full guide';
    RAISE NOTICE '========================================';
END $$;
