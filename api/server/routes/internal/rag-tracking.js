const express = require('express');
const { CompanyUsage } = require('~/models/company');
const { logger } = require('~/config');

const router = express.Router();

/**
 * Internal endpoint for RAG service to track embedding usage
 * This endpoint is called by the RAG service (vertex-ai-test/rag-service.js)
 * NOT by frontend - it's internal service-to-service communication
 */
router.post('/track-rag-usage', async (req, res) => {
  try {
    const {
      userId,
      sessionId,
      model,
      endpoint,
      endpointType,
      tokensUsed,
      cost,
      modelTier,
      requestTime,
      responseTime,
      latency,
      success,
      requestPath,
      requestType,
      metadata
    } = req.body;

    // Validate required fields
    if (!userId || !model || !endpoint) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, model, endpoint'
      });
    }

    // Map user role (simple mapping since we don't have full user object)
    const userRole = 'employee'; // Default for RAG operations

    // Create usage record
    const usageRecord = new CompanyUsage({
      userId: userId,
      sessionId: sessionId || `rag_${Date.now()}`,
      model: model,
      endpoint: endpoint,
      endpointType: endpointType || 'embedding',
      tokensUsed: {
        input: tokensUsed?.input || 0,
        output: tokensUsed?.output || 0,
        total: tokensUsed?.total || 0
      },
      cost: {
        input: cost?.input || 0,
        output: cost?.output || 0,
        total: cost?.total || 0
      },
      modelTier: modelTier || 'tool',
      businessUnit: 'general',
      userRole: userRole,
      requestTime: requestTime ? new Date(requestTime) : new Date(),
      responseTime: responseTime ? new Date(responseTime) : new Date(),
      latency: latency || 0,
      success: success !== false,
      requestPath: requestPath || '/rag/embedding',
      requestType: requestType || 'embedding',
      metadata: metadata || {}
    });

    await usageRecord.save();

    logger.info('[RAG Tracking] Embedding usage tracked:', {
      userId,
      model,
      operation: metadata?.operation,
      embeddingCount: metadata?.embedding_count,
      cost: cost?.total
    });

    res.status(201).json({
      success: true,
      message: 'RAG usage tracked successfully',
      usage_id: usageRecord._id
    });

  } catch (error) {
    logger.error('[RAG Tracking] Error tracking RAG usage:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to track RAG usage',
      details: error.message
    });
  }
});

module.exports = router;
