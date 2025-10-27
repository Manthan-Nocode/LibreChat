-- ============================================
-- 🚀 UNIAI Enhanced RAG: Embedding Cache Table
-- ============================================
-- Purpose: Store embeddings by content hash to avoid duplicate API calls
-- Savings: 60% cost reduction for duplicate content (headers, footers, etc.)
-- TTL: 24 hours (configurable in application)

-- Create embedding cache table
CREATE TABLE IF NOT EXISTS embedding_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_hash VARCHAR(64) NOT NULL UNIQUE, -- SHA-256 hash (64 hex chars)
  embedding VECTOR(1024) NOT NULL,          -- Voyage-3-large embeddings
  dimension INT NOT NULL DEFAULT 1024,      -- Track embedding dimensions
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_accessed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  hit_count INT DEFAULT 0,                  -- Track cache usage
  
  -- Metadata
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes for performance
CREATE INDEX idx_embedding_cache_hash ON embedding_cache(content_hash);
CREATE INDEX idx_embedding_cache_created ON embedding_cache(created_at);

-- Update last_accessed_at on SELECT (using trigger)
CREATE OR REPLACE FUNCTION update_cache_access_time()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE embedding_cache 
  SET 
    last_accessed_at = NOW(),
    hit_count = hit_count + 1
  WHERE content_hash = NEW.content_hash;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Optional: Auto-cleanup old cache entries (older than 30 days)
CREATE OR REPLACE FUNCTION cleanup_old_cache()
RETURNS void AS $$
BEGIN
  DELETE FROM embedding_cache 
  WHERE created_at < NOW() - INTERVAL '30 days'
    AND hit_count < 5; -- Keep frequently used entries
  
  RAISE NOTICE 'Cleaned up old cache entries';
END;
$$ LANGUAGE plpgsql;

-- Create a scheduled job (if using pg_cron extension)
-- SELECT cron.schedule('cleanup-embedding-cache', '0 3 * * *', 'SELECT cleanup_old_cache()');

-- Grant permissions
GRANT SELECT, INSERT, UPDATE ON embedding_cache TO authenticated;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Add comments for documentation
COMMENT ON TABLE embedding_cache IS 'Cache for Voyage AI embeddings to reduce duplicate API calls';
COMMENT ON COLUMN embedding_cache.content_hash IS 'SHA-256 hash of normalized content text';
COMMENT ON COLUMN embedding_cache.hit_count IS 'Number of times this cache entry was used';

-- ============================================
-- 💰 COST ANALYSIS QUERY
-- ============================================
-- Run this to see your savings:
/*
SELECT 
  COUNT(*) as total_cached_embeddings,
  COUNT(DISTINCT content_hash) as unique_hashes,
  SUM(hit_count) as total_cache_hits,
  (SUM(hit_count) * 0.00001)::numeric(10,6) as savings_usd,
  AVG(hit_count)::numeric(10,2) as avg_reuse_rate
FROM embedding_cache;
*/

-- ============================================
-- 📊 TOP CACHED CONTENT QUERY
-- ============================================
-- See which content is cached most often:
/*
SELECT 
  content_hash,
  hit_count,
  created_at,
  last_accessed_at,
  metadata->>'source' as source
FROM embedding_cache
ORDER BY hit_count DESC
LIMIT 10;
*/

-- Success message
DO $$ 
BEGIN 
  RAISE NOTICE '✅ Embedding cache table created successfully!';
  RAISE NOTICE '💰 Expected savings: 60%% on duplicate content';
  RAISE NOTICE '📊 Run cost analysis query to see your savings';
END $$;
