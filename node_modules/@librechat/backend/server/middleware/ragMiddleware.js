const { logger } = require('@librechat/data-schemas');
const { getRAGContext } = require('~/server/services/Files/RAG/integration');

/**
 * RAG Middleware - Injects relevant context from uploaded documents into user messages
 * This middleware runs before chat completion to enhance messages with retrieved context
 */
const ragMiddleware = async (req, res, next) => {
  try {
    const { text, conversationId, parentMessageId } = req.body;
    
    // Only process if we have text content
    if (!text || typeof text !== 'string') {
      return next();
    }

    logger.debug('[RAG Middleware] Processing message for RAG context', {
      textLength: text.length,
      conversationId,
      parentMessageId,
    });

    // Get RAG context based on the user's message
    const ragContext = await getRAGContext(text, req.user?.id);

    // If we have relevant context, enhance the message
    if (ragContext && ragContext.trim().length > 0) {
      const enhancedText = `${ragContext}

User's question: ${text}

Please answer the user's question using the provided context from their uploaded documents. If the context doesn't contain relevant information for the question, please say so and provide a general response.`;

      // Replace the original text with enhanced version
      req.body.text = enhancedText;
      
      logger.info('[RAG Middleware] Enhanced message with RAG context', {
        originalLength: text.length,
        enhancedLength: enhancedText.length,
        hasContext: true,
      });
    } else {
      logger.debug('[RAG Middleware] No relevant RAG context found for message');
    }

    next();
  } catch (error) {
    logger.error('[RAG Middleware] Error processing RAG context:', error);
    // Don't fail the request if RAG processing fails - just continue without context
    next();
  }
};

module.exports = ragMiddleware;