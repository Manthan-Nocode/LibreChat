-- ============================================
-- Migration: Add missing columns for Enhanced RAG Service
-- Date: 2025-11-02
-- Purpose: Update schema to match rag-service-enhanced.js requirements
-- ============================================

-- 1. Add missing columns to rag_documents table
ALTER TABLE rag_documents 
ADD COLUMN IF NOT EXISTS entity_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS embedding_dimensions INTEGER DEFAULT 1024,
ADD COLUMN IF NOT EXISTS storage_metadata JSONB;

-- 2. Update embedding vector size from 768 to 1024 for Voyage AI
ALTER TABLE rag_documents 
ALTER COLUMN embedding TYPE vector(1024);

-- 3. Add missing columns to rag_document_chunks table  
ALTER TABLE rag_document_chunks 
ADD COLUMN IF NOT EXISTS user_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS embedding_dimensions INTEGER DEFAULT 1024,
ADD COLUMN IF NOT EXISTS start_char INTEGER,
ADD COLUMN IF NOT EXISTS end_char INTEGER;

-- 4. Update chunks embedding vector size
ALTER TABLE rag_document_chunks 
ALTER COLUMN embedding TYPE vector(1024);

-- 5. Add indexes for better performance
CREATE INDEX IF NOT EXISTS idx_rag_documents_entity_id ON rag_documents(entity_id);
CREATE INDEX IF NOT EXISTS idx_rag_documents_user_id ON rag_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_rag_document_chunks_user_id ON rag_document_chunks(user_id);
CREATE INDEX IF NOT EXISTS idx_rag_document_chunks_content_hash ON rag_document_chunks(content_hash);

-- 6. Add comments for documentation
COMMENT ON COLUMN rag_documents.entity_id IS 'Optional entity/company ID for multi-tenant support';
COMMENT ON COLUMN rag_documents.embedding_dimensions IS 'Actual dimensions of the embedding vector (1024 for Voyage AI)';
COMMENT ON COLUMN rag_documents.storage_metadata IS 'Additional storage metadata from LibreChat';
COMMENT ON COLUMN rag_document_chunks.user_id IS 'User ID for multi-tenant support';
COMMENT ON COLUMN rag_document_chunks.embedding_dimensions IS 'Actual dimensions of chunk embedding (1024 for Voyage AI)';
COMMENT ON COLUMN rag_document_chunks.start_char IS 'Starting character position of chunk in original document';
COMMENT ON COLUMN rag_document_chunks.end_char IS 'Ending character position of chunk in original document';

-- 7. Update any existing records
UPDATE rag_documents SET embedding_dimensions = 1024 WHERE embedding IS NOT NULL AND embedding_dimensions IS NULL;
UPDATE rag_document_chunks SET embedding_dimensions = 1024 WHERE embedding IS NOT NULL AND embedding_dimensions IS NULL;

-- Success message
DO $$ 
BEGIN 
  RAISE NOTICE '✅ Migration completed successfully!';
  RAISE NOTICE '📊 Schema now supports:';
  RAISE NOTICE '   - Voyage AI embeddings (1024 dimensions)';
  RAISE NOTICE '   - Entity/tenant support (entity_id)';
  RAISE NOTICE '   - Storage metadata tracking';
  RAISE NOTICE '   - Embedding dimensions tracking';
END $$;
