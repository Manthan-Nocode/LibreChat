-- Migration: Add embedding_dimensions column and fix vector size for Voyage AI
-- Date: 2025-11-02
-- Description: Update rag_documents table to support voyage-3-large (1024 dims)

-- Add embedding_dimensions column to track the actual dimensions used
ALTER TABLE rag_documents 
ADD COLUMN IF NOT EXISTS embedding_dimensions INTEGER;

-- Update the embedding vector size from 768 to 1024 for voyage-3-large
-- Note: This requires recreating the column in PostgreSQL
ALTER TABLE rag_documents 
DROP COLUMN IF EXISTS embedding CASCADE;

ALTER TABLE rag_documents 
ADD COLUMN embedding vector(1024);

-- Update chunks table as well
ALTER TABLE rag_document_chunks 
DROP COLUMN IF EXISTS embedding CASCADE;

ALTER TABLE rag_document_chunks 
ADD COLUMN embedding vector(1024);

-- Add embedding_dimensions to chunks table too
ALTER TABLE rag_document_chunks 
ADD COLUMN IF NOT EXISTS embedding_dimensions INTEGER;

-- Update any existing records (if needed)
UPDATE rag_documents SET embedding_dimensions = 1024 WHERE embedding IS NOT NULL;
UPDATE rag_document_chunks SET embedding_dimensions = 1024 WHERE embedding IS NOT NULL;

COMMENT ON COLUMN rag_documents.embedding_dimensions IS 'Actual dimensions of the embedding vector (e.g., 768 for Vertex AI, 1024 for Voyage AI)';
COMMENT ON COLUMN rag_document_chunks.embedding_dimensions IS 'Actual dimensions of the embedding vector';
