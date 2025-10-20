const axios = require('axios');
const { logger } = require('~/config');

/**
 * UNIAI RAG Service Integration
 * Processes uploaded files through our Vertex AI + Supabase RAG system
 */

const RAG_SERVICE_URL = process.env.RAG_SERVICE_URL || 'http://localhost:3081';

/**
 * Check if RAG service is enabled and available
 * @returns {Promise<boolean>}
 */
async function isRAGServiceAvailable() {
  try {
    const response = await axios.get(`${RAG_SERVICE_URL}/health`, { timeout: 2000 });
    return response.status === 200;
  } catch (error) {
    logger.warn('[RAG Integration] RAG service not available:', error.message);
    return false;
  }
}

/**
 * Extract text content from file based on MIME type
 * @param {Express.Multer.File} file - The uploaded file
 * @param {string} content - Optional pre-extracted content
 * @returns {Promise<string|null>} - Extracted text content or null
 */
async function extractFileContent(file, content = null) {
  if (content) {
    return content;
  }

  const fs = require('fs').promises;
  
  try {
    // Handle text files
    if (file.mimetype.startsWith('text/') || 
        file.mimetype === 'application/json' ||
        file.mimetype === 'application/javascript' ||
        file.originalname.match(/\.(md|txt|csv|log|py|js|ts|html|css|xml|yaml|yml)$/i)) {
      
      const buffer = await fs.readFile(file.path);
      return buffer.toString('utf-8');
    }

    // Handle PDF files (basic extraction - you might want to add pdf-parse library)
    if (file.mimetype === 'application/pdf') {
      logger.info('[RAG Integration] PDF file detected - basic text extraction not implemented');
      return `PDF Document: ${file.originalname}\nContent extraction requires additional PDF processing.`;
    }

    // Handle Microsoft Office files
    if (file.mimetype.includes('officedocument') || file.mimetype.includes('msword')) {
      logger.info('[RAG Integration] Office document detected - text extraction not implemented');
      return `Office Document: ${file.originalname}\nContent extraction requires additional document processing.`;
    }

    logger.debug('[RAG Integration] Unsupported file type for content extraction:', file.mimetype);
    return null;
    
  } catch (error) {
    logger.error('[RAG Integration] Error extracting file content:', error);
    return null;
  }
}

/**
 * Process file through RAG service
 * @param {Object} params - Parameters object
 * @param {Express.Multer.File} params.file - The uploaded file
 * @param {string} params.file_id - Unique file identifier
 * @param {string} params.user_id - User identifier
 * @param {string} [params.content] - Pre-extracted content (optional)
 * @returns {Promise<Object|null>} - RAG processing result or null
 */
async function processFileWithRAG({ file, file_id, user_id, content = null }) {
  try {
    // Check if RAG service is available
    const isAvailable = await isRAGServiceAvailable();
    if (!isAvailable) {
      logger.debug('[RAG Integration] RAG service not available, skipping processing');
      return null;
    }

    // Extract file content
    const textContent = await extractFileContent(file, content);
    if (!textContent || textContent.trim().length === 0) {
      logger.debug('[RAG Integration] No text content found in file:', file.originalname);
      return null;
    }

    // Skip very small files (less than 50 characters)
    if (textContent.length < 50) {
      logger.debug('[RAG Integration] File content too small for RAG processing');
      return null;
    }

    logger.info(`[RAG Integration] Processing file through RAG: ${file.originalname} (${textContent.length} chars)`);

    // Send to RAG service
    const response = await axios.post(`${RAG_SERVICE_URL}/upload`, {
      file_id: file_id,
      user_id: user_id,
      filename: file.originalname,
      content: textContent,
      mime_type: file.mimetype,
      file_size: file.size
    }, {
      timeout: 30000, // 30 second timeout for large files
      headers: {
        'Content-Type': 'application/json'
      }
    });

    if (response.status === 200 || response.status === 409) { // 409 = already exists
      logger.info('[RAG Integration] File successfully processed by RAG service:', {
        file_id,
        filename: file.originalname,
        processing_time: response.data.processing_time_ms,
        embedding_dims: response.data.embedding_dimensions
      });

      return {
        success: true,
        rag_document_id: response.data.document_id,
        embedding_dimensions: response.data.embedding_dimensions,
        processing_time_ms: response.data.processing_time_ms,
        content_length: textContent.length
      };
    }

    logger.warn('[RAG Integration] Unexpected response from RAG service:', response.status);
    return null;

  } catch (error) {
    if (error.response?.status === 409) {
      // Document already exists - this is okay
      logger.debug('[RAG Integration] Document already exists in RAG system');
      return { success: true, already_exists: true };
    }

    logger.error('[RAG Integration] Error processing file with RAG:', {
      error: error.message,
      file: file.originalname,
      file_id,
      response: error.response?.data
    });
    
    // Don't throw - RAG processing is optional and shouldn't break file uploads
    return null;
  }
}

/**
 * Search for relevant documents using RAG
 * @param {Object} params - Parameters object
 * @param {string} params.query - Search query
 * @param {string} params.user_id - User identifier
 * @param {number} [params.match_count] - Number of results to return
 * @returns {Promise<Object|null>} - Search results or null
 */
async function searchRAGDocuments({ query, user_id, match_count = 5 }) {
  try {
    const isAvailable = await isRAGServiceAvailable();
    if (!isAvailable) {
      return null;
    }

    const response = await axios.post(`${RAG_SERVICE_URL}/search`, {
      query,
      user_id,
      match_count,
      search_chunks: true
    }, {
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json'
      }
    });

    if (response.status === 200) {
      logger.debug(`[RAG Integration] Search completed: ${response.data.total_results} results`);
      return response.data;
    }

    return null;

  } catch (error) {
    logger.error('[RAG Integration] Error searching RAG documents:', error.message);
    return null;
  }
}

/**
 * Get RAG context for a user's query
 * This can be called by chat handlers to provide context from uploaded files
 * @param {string} query - User's query/message
 * @param {string} user_id - User identifier
 * @returns {Promise<string>} - Contextual information from RAG system
 */
async function getRAGContext(query, user_id) {
  try {
    const searchResults = await searchRAGDocuments({ 
      query, 
      user_id, 
      match_count: 3 
    });

    if (!searchResults || !searchResults.results || searchResults.results.length === 0) {
      return '';
    }

    // Format context from search results
    const contextParts = searchResults.results
      .filter(result => result.similarity > 0.6) // Only include relevant results
      .map(result => {
        return `[From ${result.filename}]: ${result.chunk_content || result.content}`;
      });

    if (contextParts.length === 0) {
      return '';
    }

    const context = `Based on your uploaded documents:\n\n${contextParts.join('\n\n')}\n\n`;
    
    logger.debug(`[RAG Integration] Providing context from ${contextParts.length} documents`);
    return context;

  } catch (error) {
    logger.error('[RAG Integration] Error getting RAG context:', error.message);
    return '';
  }
}

module.exports = {
  processFileWithRAG,
  searchRAGDocuments,
  getRAGContext,
  isRAGServiceAvailable,
  extractFileContent
};