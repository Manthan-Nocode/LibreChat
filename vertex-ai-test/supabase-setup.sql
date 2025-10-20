-- UNIAI RAG MVP Database Setup Script
-- Run this in Supabase SQL Editor

-- 1. Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Create documents table for RAG
CREATE TABLE IF NOT EXISTS rag_documents (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    file_id VARCHAR(255) NOT NULL UNIQUE,
    user_id VARCHAR(255) NOT NULL,
    filename VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    embedding vector(768), -- Google Vertex AI text-embedding-004 dimensions
    file_size BIGINT,
    mime_type VARCHAR(100),
    chunk_count INTEGER DEFAULT 1,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Create document chunks table for large files
CREATE TABLE IF NOT EXISTS rag_document_chunks (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    document_id UUID REFERENCES rag_documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    embedding vector(768),
    token_count INTEGER,
    start_char INTEGER,
    end_char INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Create indexes for optimal performance (Free tier optimized)
CREATE INDEX IF NOT EXISTS rag_documents_embedding_idx 
ON rag_documents USING ivfflat (embedding vector_cosine_ops) 
WITH (lists = 100); -- Optimized for free tier

CREATE INDEX IF NOT EXISTS rag_chunks_embedding_idx 
ON rag_document_chunks USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

-- Standard indexes
CREATE INDEX IF NOT EXISTS rag_documents_user_id_idx ON rag_documents(user_id);
CREATE INDEX IF NOT EXISTS rag_documents_file_id_idx ON rag_documents(file_id);
CREATE INDEX IF NOT EXISTS rag_documents_created_at_idx ON rag_documents(created_at DESC);
CREATE INDEX IF NOT EXISTS rag_chunks_document_id_idx ON rag_document_chunks(document_id);

-- 5. Enable Row Level Security (RLS) for data protection
ALTER TABLE rag_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE rag_document_chunks ENABLE ROW LEVEL SECURITY;

-- 6. Create RLS policies for user data isolation
CREATE POLICY "Users can access their own documents" 
ON rag_documents FOR ALL 
USING (user_id = current_setting('request.jwt.claims', true)::json->>'sub');

CREATE POLICY "Users can access chunks of their documents" 
ON rag_document_chunks FOR ALL 
USING (
    EXISTS (
        SELECT 1 FROM rag_documents 
        WHERE rag_documents.id = rag_document_chunks.document_id 
        AND rag_documents.user_id = current_setting('request.jwt.claims', true)::json->>'sub'
    )
);

-- 7. Create helper functions for vector similarity search
CREATE OR REPLACE FUNCTION search_documents(
    query_embedding vector(768),
    match_threshold float DEFAULT 0.7,
    match_count int DEFAULT 5,
    filter_user_id text DEFAULT NULL
)
RETURNS TABLE (
    document_id uuid,
    file_id varchar,
    filename varchar,
    content text,
    similarity float
)
LANGUAGE sql
AS $$
    SELECT
        id as document_id,
        file_id,
        filename,
        content,
        1 - (embedding <=> query_embedding) as similarity
    FROM rag_documents
    WHERE 
        (filter_user_id IS NULL OR user_id = filter_user_id)
        AND (embedding <=> query_embedding) < (1 - match_threshold)
    ORDER BY embedding <=> query_embedding
    LIMIT match_count;
$$;

-- 8. Create function for chunk-based search (better for large documents)
CREATE OR REPLACE FUNCTION search_document_chunks(
    query_embedding vector(768),
    match_threshold float DEFAULT 0.7,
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

-- 9. Create analytics table for tracking usage (optional)
CREATE TABLE IF NOT EXISTS rag_analytics (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id VARCHAR(255),
    action VARCHAR(50), -- 'upload', 'search', 'delete'
    file_id VARCHAR(255),
    query_text TEXT,
    results_count INTEGER,
    processing_time_ms INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS rag_analytics_user_id_idx ON rag_analytics(user_id);
CREATE INDEX IF NOT EXISTS rag_analytics_created_at_idx ON rag_analytics(created_at DESC);

-- 10. Insert test data to verify setup
INSERT INTO rag_documents (
    file_id, 
    user_id, 
    filename, 
    content, 
    file_size, 
    mime_type,
    metadata
) VALUES (
    'test-doc-001',
    'test-user',
    'test-document.txt',
    'This is a test document for UNIAI RAG system verification. LibreChat integration with Google Vertex AI embeddings.',
    128,
    'text/plain',
    '{"source": "setup_test", "version": "1.0"}'
);

-- Success message
SELECT 'UNIAI RAG Database Setup Complete! ✅' as status,
       'Ready for Vertex AI + Supabase integration' as message;