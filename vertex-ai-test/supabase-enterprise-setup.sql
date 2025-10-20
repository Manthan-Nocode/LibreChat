-- ================================================================
-- ENTERPRISE-GRADE RAG SYSTEM - SUPABASE DATABASE SETUP
-- ================================================================
-- Project: UNIAI LibreChat RAG with LangChain Integration
-- Database: PostgreSQL 15+ with pgvector
-- Version: 2.0 (Production Ready)
-- Created: 2025-10-16
-- ================================================================

-- ================================================================
-- SECTION 1: EXTENSIONS & PERFORMANCE
-- ================================================================

-- Enable pgvector for vector similarity search (REQUIRED)
CREATE EXTENSION IF NOT EXISTS vector;

-- Enable pgcrypto for gen_random_uuid() and digest() (REQUIRED)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Enable pg_stat_statements for query performance monitoring
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

-- Enable pg_trgm for fuzzy text search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ================================================================
-- SECTION 2: CORE TABLES
-- ================================================================

-- Main documents table
CREATE TABLE IF NOT EXISTS rag_documents (
    -- Primary identifiers
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    file_id VARCHAR(255) NOT NULL UNIQUE,
    user_id VARCHAR(255) NOT NULL,
    
    -- Document metadata
    filename VARCHAR(500) NOT NULL,
    file_size BIGINT NOT NULL CHECK (file_size >= 0),
    mime_type VARCHAR(100) NOT NULL,
    
    -- Content & embeddings
    content TEXT NOT NULL CHECK (length(content) > 0),
    embedding vector(768), -- Vertex AI text-embedding-004 (768 dimensions)
    
    -- Chunking info
    chunk_count INTEGER DEFAULT 1 CHECK (chunk_count > 0),
    
    -- Extended metadata (JSONB for flexibility)
    metadata JSONB DEFAULT '{}',
    
    -- Processing info
    processing_status VARCHAR(50) DEFAULT 'completed' 
        CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed')),
    error_message TEXT,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    last_accessed_at TIMESTAMP WITH TIME ZONE
);

-- Document chunks table (for large files)
CREATE TABLE IF NOT EXISTS rag_document_chunks (
    -- Primary identifiers
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    document_id UUID NOT NULL REFERENCES rag_documents(id) ON DELETE CASCADE,
    
    -- Chunk metadata
    chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
    token_count INTEGER CHECK (token_count >= 0),
    start_char INTEGER NOT NULL CHECK (start_char >= 0),
    end_char INTEGER NOT NULL CHECK (end_char > start_char),
    
    -- Content & embeddings
    content TEXT NOT NULL CHECK (length(content) > 0),
    embedding vector(768) NOT NULL,
    
    -- Search optimization
    content_hash VARCHAR(64), -- For deduplication
    
    -- Extended metadata
    metadata JSONB DEFAULT '{}',
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    
    -- Ensure unique chunks per document
    UNIQUE (document_id, chunk_index)
);

-- Analytics & usage tracking
CREATE TABLE IF NOT EXISTS rag_analytics (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    action VARCHAR(50) NOT NULL 
        CHECK (action IN ('upload', 'search', 'query', 'delete', 'embed')),
    
    -- Request details
    file_id VARCHAR(255),
    query_text TEXT,
    results_count INTEGER CHECK (results_count >= 0),
    
    -- Performance metrics
    processing_time_ms INTEGER CHECK (processing_time_ms >= 0),
    embedding_cost_usd DECIMAL(10, 6),
    
    -- Session tracking
    session_id VARCHAR(255),
    ip_address INET,
    user_agent TEXT,
    
    -- Extended data
    metadata JSONB DEFAULT '{}',
    
    -- Timestamp
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- User quotas & rate limiting
CREATE TABLE IF NOT EXISTS rag_user_quotas (
    user_id VARCHAR(255) PRIMARY KEY,
    
    -- Quota limits
    monthly_upload_limit INTEGER DEFAULT 1000 CHECK (monthly_upload_limit >= 0),
    monthly_query_limit INTEGER DEFAULT 10000 CHECK (monthly_query_limit >= 0),
    max_file_size_mb INTEGER DEFAULT 50 CHECK (max_file_size_mb > 0),
    
    -- Current usage (reset monthly)
    monthly_uploads_used INTEGER DEFAULT 0 CHECK (monthly_uploads_used >= 0),
    monthly_queries_used INTEGER DEFAULT 0 CHECK (monthly_queries_used >= 0),
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    quota_reset_date TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- ================================================================
-- SECTION 3: HIGH-PERFORMANCE INDEXES
-- ================================================================

-- Vector similarity indexes (IVFFlat for speed, HNSW for accuracy)
-- IVFFlat: Fast approximate search, good for 100k-1M vectors
CREATE INDEX IF NOT EXISTS idx_rag_documents_embedding_ivfflat
ON rag_documents USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100); -- Adjust based on data size: sqrt(total_rows)

CREATE INDEX IF NOT EXISTS idx_rag_chunks_embedding_ivfflat
ON rag_document_chunks USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

-- Standard B-tree indexes for lookups
CREATE INDEX IF NOT EXISTS idx_rag_documents_user_id 
ON rag_documents(user_id);

CREATE INDEX IF NOT EXISTS idx_rag_documents_file_id 
ON rag_documents(file_id);

CREATE INDEX IF NOT EXISTS idx_rag_documents_created_at 
ON rag_documents(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rag_documents_status 
ON rag_documents(processing_status);

-- Chunk indexes
CREATE INDEX IF NOT EXISTS idx_rag_chunks_document_id 
ON rag_document_chunks(document_id);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_hash 
ON rag_document_chunks(content_hash);

-- GIN indexes for JSONB metadata search
CREATE INDEX IF NOT EXISTS idx_rag_documents_metadata 
ON rag_documents USING GIN(metadata jsonb_path_ops);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_metadata 
ON rag_document_chunks USING GIN(metadata jsonb_path_ops);

-- Full-text search indexes (for hybrid search)
CREATE INDEX IF NOT EXISTS idx_rag_documents_content_fulltext 
ON rag_documents USING GIN(to_tsvector('english', content));

CREATE INDEX IF NOT EXISTS idx_rag_chunks_content_fulltext 
ON rag_document_chunks USING GIN(to_tsvector('english', content));

-- Trigram indexes for fuzzy search
CREATE INDEX IF NOT EXISTS idx_rag_documents_filename_trgm 
ON rag_documents USING GIN(filename gin_trgm_ops);

-- Analytics indexes
CREATE INDEX IF NOT EXISTS idx_rag_analytics_user_id_created 
ON rag_analytics(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rag_analytics_action_created 
ON rag_analytics(action, created_at DESC);

-- ================================================================
-- SECTION 4: ROW LEVEL SECURITY (RLS)
-- ================================================================

-- Enable RLS on all tables
ALTER TABLE rag_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE rag_document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE rag_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE rag_user_quotas ENABLE ROW LEVEL SECURITY;

-- Documents: Users can only access their own documents
DROP POLICY IF EXISTS users_access_own_documents ON rag_documents;
CREATE POLICY users_access_own_documents 
ON rag_documents FOR ALL 
USING (
    user_id = COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::json->>'sub',
        'anonymous'
    )
    OR COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::json->>'role',
        ''
    ) = 'service_role'
)
WITH CHECK (
    user_id = COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::json->>'sub',
        'anonymous'
    )
    OR COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::json->>'role',
        ''
    ) = 'service_role'
);

-- Chunks: Access through parent document ownership
DROP POLICY IF EXISTS users_access_own_chunks ON rag_document_chunks;
CREATE POLICY users_access_own_chunks 
ON rag_document_chunks FOR ALL 
USING (
    EXISTS (
        SELECT 1 FROM rag_documents 
        WHERE rag_documents.id = rag_document_chunks.document_id 
        AND (
            rag_documents.user_id = COALESCE(
                NULLIF(current_setting('request.jwt.claims', true), '')::json->>'sub',
                'anonymous'
            )
            OR COALESCE(
                NULLIF(current_setting('request.jwt.claims', true), '')::json->>'role',
                ''
            ) = 'service_role'
        )
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM rag_documents 
        WHERE rag_documents.id = rag_document_chunks.document_id 
        AND (
            rag_documents.user_id = COALESCE(
                NULLIF(current_setting('request.jwt.claims', true), '')::json->>'sub',
                'anonymous'
            )
            OR COALESCE(
                NULLIF(current_setting('request.jwt.claims', true), '')::json->>'role',
                ''
            ) = 'service_role'
        )
    )
);

-- Analytics: Users can only see their own analytics
DROP POLICY IF EXISTS users_access_own_analytics ON rag_analytics;
CREATE POLICY users_access_own_analytics 
ON rag_analytics FOR ALL 
USING (
    user_id = COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::json->>'sub',
        'anonymous'
    )
    OR COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::json->>'role',
        ''
    ) = 'service_role'
)
WITH CHECK (
    user_id = COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::json->>'sub',
        'anonymous'
    )
    OR COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::json->>'role',
        ''
    ) = 'service_role'
);

-- Quotas: Users can only see their own quotas
DROP POLICY IF EXISTS users_access_own_quotas ON rag_user_quotas;
CREATE POLICY users_access_own_quotas 
ON rag_user_quotas FOR ALL 
USING (
    user_id = COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::json->>'sub',
        'anonymous'
    )
    OR COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::json->>'role',
        ''
    ) = 'service_role'
)
WITH CHECK (
    user_id = COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::json->>'sub',
        'anonymous'
    )
    OR COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::json->>'role',
        ''
    ) = 'service_role'
);

-- ================================================================
-- SECTION 5: ADVANCED SEARCH FUNCTIONS
-- ================================================================

-- Vector similarity search with metadata filtering
CREATE OR REPLACE FUNCTION search_documents_advanced(
    query_embedding vector(768),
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
        file_id,
        filename,
        content,
        1 - (embedding <=> query_embedding) as similarity,
        metadata,
        created_at
    FROM rag_documents
    WHERE 
        (filter_user_id IS NULL OR user_id = filter_user_id)
        AND embedding IS NOT NULL
        AND (embedding <=> query_embedding) < (1 - match_threshold)
        AND processing_status = 'completed'
        AND (filter_metadata IS NULL OR metadata @> filter_metadata)
    ORDER BY embedding <=> query_embedding
    LIMIT match_count;
$$;

-- Chunk-based search with improved ranking
CREATE OR REPLACE FUNCTION search_chunks_advanced(
    query_embedding vector(768),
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

-- Hybrid search: Vector + Full-text combined
CREATE OR REPLACE FUNCTION hybrid_search(
    query_text text,
    query_embedding vector(768),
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

-- ================================================================
-- SECTION 6: TRIGGERS & AUTOMATION
-- ================================================================

-- Auto-update timestamp trigger function
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to documents table
DROP TRIGGER IF EXISTS trg_rag_documents_updated_at ON rag_documents;
CREATE TRIGGER trg_rag_documents_updated_at
    BEFORE UPDATE ON rag_documents
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at();

-- Apply trigger to chunks table
DROP TRIGGER IF EXISTS trg_rag_chunks_updated_at ON rag_document_chunks;
CREATE TRIGGER trg_rag_chunks_updated_at
    BEFORE UPDATE ON rag_document_chunks
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at();

-- Apply trigger to quotas table
DROP TRIGGER IF EXISTS trg_rag_quotas_updated_at ON rag_user_quotas;
CREATE TRIGGER trg_rag_quotas_updated_at
    BEFORE UPDATE ON rag_user_quotas
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at();

-- Auto-generate content hash for chunks
CREATE OR REPLACE FUNCTION generate_content_hash()
RETURNS TRIGGER AS $$
BEGIN
    NEW.content_hash = encode(digest(NEW.content, 'sha256'), 'hex');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_chunk_content_hash ON rag_document_chunks;
CREATE TRIGGER trg_chunk_content_hash
    BEFORE INSERT OR UPDATE OF content ON rag_document_chunks
    FOR EACH ROW
    EXECUTE FUNCTION generate_content_hash();

-- ================================================================
-- SECTION 7: MONITORING & MAINTENANCE VIEWS
-- ================================================================

-- System health dashboard
DROP VIEW IF EXISTS rag_system_health;
CREATE VIEW rag_system_health AS
SELECT
    -- Document stats
    (SELECT COUNT(*)::bigint FROM rag_documents) as total_documents,
    (SELECT COUNT(*)::bigint FROM rag_documents WHERE created_at > NOW() - INTERVAL '24 hours') as documents_last_24h,
    (SELECT COUNT(*)::bigint FROM rag_document_chunks) as total_chunks,
    (SELECT COALESCE(AVG(chunk_count), 0)::numeric FROM rag_documents) as avg_chunks_per_doc,
    
    -- User stats
    (SELECT COUNT(DISTINCT user_id)::bigint FROM rag_documents) as active_users,
    
    -- Storage stats
    (SELECT COALESCE(pg_size_pretty(pg_total_relation_size('rag_documents')), '0 bytes')::text) as documents_table_size,
    (SELECT COALESCE(pg_size_pretty(pg_total_relation_size('rag_document_chunks')), '0 bytes')::text) as chunks_table_size,
    
    -- Performance stats
    (SELECT COUNT(*)::bigint FROM rag_analytics WHERE created_at > NOW() - INTERVAL '1 hour') as queries_last_hour,
    (SELECT COALESCE(AVG(processing_time_ms), 0)::numeric FROM rag_analytics WHERE created_at > NOW() - INTERVAL '24 hours') as avg_processing_time_ms,
    
    -- Status
    NOW() as snapshot_time;

-- User activity summary
DROP VIEW IF EXISTS rag_user_activity;
CREATE VIEW rag_user_activity AS
SELECT
    user_id::varchar,
    COUNT(DISTINCT CASE WHEN action = 'upload' THEN id END)::bigint as total_uploads,
    COUNT(DISTINCT CASE WHEN action = 'query' THEN id END)::bigint as total_queries,
    MAX(created_at) as last_activity,
    COALESCE(AVG(CASE WHEN action = 'query' THEN processing_time_ms END), 0)::numeric as avg_query_time_ms
FROM rag_analytics
GROUP BY user_id;

-- ================================================================
-- SECTION 8: INITIAL DATA & VERIFICATION
-- ================================================================

-- Create default quota for service account
INSERT INTO rag_user_quotas (user_id, monthly_upload_limit, monthly_query_limit, max_file_size_mb)
VALUES ('librechat-user', 10000, 100000, 500)
ON CONFLICT (user_id) DO NOTHING;

-- Verification query
DO $$
DECLARE
    table_count int;
    index_count int;
    function_count int;
BEGIN
    SELECT COUNT(*) INTO table_count 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name LIKE 'rag_%'
    AND table_type = 'BASE TABLE';
    
    SELECT COUNT(*) INTO index_count 
    FROM pg_indexes 
    WHERE schemaname = 'public' 
    AND indexname LIKE 'idx_rag_%';
    
    SELECT COUNT(*) INTO function_count 
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public'
    AND p.proname IN ('search_documents_advanced', 'search_chunks_advanced', 'hybrid_search');
    
    RAISE NOTICE '========================================';
    RAISE NOTICE 'ENTERPRISE RAG SETUP COMPLETE';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Tables created: %', table_count;
    RAISE NOTICE 'Indexes created: %', index_count;
    RAISE NOTICE 'Search functions: %', function_count;
    RAISE NOTICE '';
    RAISE NOTICE 'Features enabled:';
    RAISE NOTICE '  ✅ pgvector for embeddings';
    RAISE NOTICE '  ✅ pgcrypto (UUID, hashing)';
    RAISE NOTICE '  ✅ Full-text search';
    RAISE NOTICE '  ✅ Hybrid search (vector + text)';
    RAISE NOTICE '  ✅ Row Level Security';
    RAISE NOTICE '  ✅ Performance indexes';
    RAISE NOTICE '  ✅ Analytics & monitoring';
    RAISE NOTICE '  ✅ User quotas & rate limiting';
    RAISE NOTICE '  ✅ Automatic triggers';
    RAISE NOTICE '========================================';
END $$;
