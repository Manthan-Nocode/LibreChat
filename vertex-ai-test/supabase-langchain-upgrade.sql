-- ✨ LANGCHAIN RAG UPGRADE: Full-Text Search Enhancement
-- Run this in Supabase SQL Editor
-- This upgrade is NON-DESTRUCTIVE and adds features only

-- ======================================================
-- PHASE 1: Add Full-Text Search Columns
-- ======================================================

-- Add full-text search to main documents table
ALTER TABLE rag_documents 
ADD COLUMN IF NOT EXISTS content_search tsvector 
GENERATED ALWAYS AS (to_tsvector('english', content)) STORED;

-- Add full-text search to chunks table
ALTER TABLE rag_document_chunks 
ADD COLUMN IF NOT EXISTS content_search tsvector 
GENERATED ALWAYS AS (to_tsvector('english', content)) STORED;

-- ======================================================
-- PHASE 2: Create GIN Indexes for Fast Search
-- ======================================================

-- Index for document full-text search
CREATE INDEX IF NOT EXISTS idx_documents_content_search 
ON rag_documents USING GIN(content_search);

-- Index for chunk full-text search (most important for LangChain upgrade)
CREATE INDEX IF NOT EXISTS idx_chunks_content_search 
ON rag_document_chunks USING GIN(content_search);

-- ======================================================
-- PHASE 3: Enhanced Search Functions
-- ======================================================

-- Hybrid search function: Vector + Keyword
CREATE OR REPLACE FUNCTION hybrid_search_chunks(
    query_text text,
    query_embedding vector(768),
    target_file_id varchar(255),
    match_count int DEFAULT 4,
    vector_weight float DEFAULT 0.7,
    keyword_weight float DEFAULT 0.3
)
RETURNS TABLE (
    chunk_id uuid,
    document_id uuid,
    file_id varchar,
    filename varchar,
    chunk_content text,
    chunk_index int,
    vector_similarity float,
    keyword_rank float,
    combined_score float
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    WITH vector_results AS (
        SELECT
            c.id as chunk_id,
            c.document_id,
            d.file_id,
            d.filename,
            c.content as chunk_content,
            c.chunk_index,
            (1 - (c.embedding <=> query_embedding)) as similarity,
            0::float as rank
        FROM rag_document_chunks c
        JOIN rag_documents d ON c.document_id = d.id
        WHERE d.file_id = target_file_id
        ORDER BY c.embedding <=> query_embedding
        LIMIT match_count * 2
    ),
    keyword_results AS (
        SELECT
            c.id as chunk_id,
            c.document_id,
            d.file_id,
            d.filename,
            c.content as chunk_content,
            c.chunk_index,
            0::float as similarity,
            ts_rank(c.content_search, websearch_to_tsquery('english', query_text)) as rank
        FROM rag_document_chunks c
        JOIN rag_documents d ON c.document_id = d.id
        WHERE d.file_id = target_file_id
        AND c.content_search @@ websearch_to_tsquery('english', query_text)
        ORDER BY rank DESC
        LIMIT match_count * 2
    ),
    combined AS (
        SELECT
            COALESCE(v.chunk_id, k.chunk_id) as chunk_id,
            COALESCE(v.document_id, k.document_id) as document_id,
            COALESCE(v.file_id, k.file_id) as file_id,
            COALESCE(v.filename, k.filename) as filename,
            COALESCE(v.chunk_content, k.chunk_content) as chunk_content,
            COALESCE(v.chunk_index, k.chunk_index) as chunk_index,
            COALESCE(v.similarity, 0) as vector_similarity,
            COALESCE(k.rank, 0) as keyword_rank,
            (COALESCE(v.similarity, 0) * vector_weight + COALESCE(k.rank, 0) * keyword_weight) as combined_score
        FROM vector_results v
        FULL OUTER JOIN keyword_results k ON v.chunk_id = k.chunk_id
    )
    SELECT * FROM combined
    ORDER BY combined_score DESC
    LIMIT match_count;
END;
$$;

-- ======================================================
-- PHASE 4: Improved Search Function (Vector Only, Lower Threshold)
-- ======================================================

-- Update existing function with better threshold
CREATE OR REPLACE FUNCTION search_document_chunks(
    query_embedding vector(768),
    match_threshold float DEFAULT 0.5,  -- ✨ Lowered from 0.7
    match_count int DEFAULT 10,
    filter_user_id text DEFAULT NULL
)
RETURNS TABLE (
    document_id uuid,
    file_id varchar,
    filename varchar,
    chunk_content text,
    chunk_index int,
    similarity float
)
LANGUAGE sql
AS $$
    SELECT
        d.id as document_id,
        d.file_id,
        d.filename,
        c.content as chunk_content,
        c.chunk_index,
        1 - (c.embedding <=> query_embedding) as similarity
    FROM rag_document_chunks c
    JOIN rag_documents d ON c.document_id = d.id
    WHERE 
        (filter_user_id IS NULL OR d.user_id = filter_user_id)
        AND (c.embedding <=> query_embedding) < (1 - match_threshold)
    ORDER BY c.embedding <=> query_embedding
    LIMIT match_count;
$$;

-- ======================================================
-- PHASE 5: Verification & Stats
-- ======================================================

-- Check upgrade status
DO $$
DECLARE
    doc_count integer;
    chunk_count integer;
    indexed_docs integer;
    indexed_chunks integer;
BEGIN
    -- Count totals
    SELECT COUNT(*) INTO doc_count FROM rag_documents;
    SELECT COUNT(*) INTO chunk_count FROM rag_document_chunks;
    
    -- Count indexed items
    SELECT COUNT(*) INTO indexed_docs 
    FROM rag_documents 
    WHERE content_search IS NOT NULL;
    
    SELECT COUNT(*) INTO indexed_chunks 
    FROM rag_document_chunks 
    WHERE content_search IS NOT NULL;
    
    RAISE NOTICE '========================================';
    RAISE NOTICE 'LANGCHAIN RAG UPGRADE COMPLETE';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Documents: % total, % indexed', doc_count, indexed_docs;
    RAISE NOTICE 'Chunks: % total, % indexed', chunk_count, indexed_chunks;
    RAISE NOTICE '';
    RAISE NOTICE 'New features enabled:';
    RAISE NOTICE '  ✅ Full-text search on documents';
    RAISE NOTICE '  ✅ Full-text search on chunks';
    RAISE NOTICE '  ✅ GIN indexes for fast search';
    RAISE NOTICE '  ✅ Hybrid search function';
    RAISE NOTICE '  ✅ Lowered similarity threshold (0.5)';
    RAISE NOTICE '========================================';
END $$;
