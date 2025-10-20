const { CompanyUsage } = require('~/models/company');
const logger = require('~/config/winston');

/**
 * Middleware to track file uploads in CompanyUsage collection
 * Logs file upload events with metadata for analytics
 */
async function trackFileUpload(req, file, metadata = {}) {
  try {
    console.log('🔔 [TRACKING] trackFileUpload CALLED!', {
      fileName: file?.originalname,
      fileSize: file?.size,
      userId: req.user?.id
    });

    const userId = req.user?.id;
    if (!userId) {
      logger.warn('[trackFileUpload] No user ID found, skipping tracking');
      return;
    }

    // Get user's business unit if available
    const businessUnit = req.user?.businessUnit || 'Operations';
    const userRole = req.user?.role || 'employee';

    console.log('🔔 [TRACKING] Creating CompanyUsage entry...');

    // Create usage record for file upload
    await CompanyUsage.create({
      userId,
      sessionId: req.session?.id || `file-${Date.now()}`,
      businessUnit,
      userRole,
      model: 'file-upload',
      modelTier: 'standard',
      endpoint: req.path || '/api/files',
      requestTime: new Date(),
      success: true,
      cost: {
        input: 0,
        output: 0,
        total: 0 // File uploads are typically free, but you can calculate storage costs
      },
      tokensUsed: {
        input: 0,
        output: 0,
        total: 0
      },
      latency: metadata.latency || 0,
      metadata: {
        fileName: file.originalname,
        fileSize: file.size,
        fileType: file.mimetype,
        filePath: metadata.filePath,
        fileId: metadata.fileId,
        endpoint: metadata.endpoint,
        source: metadata.source || 'local',
        // Additional context
        uploadType: metadata.uploadType || 'chat-attachment',
        conversationId: metadata.conversationId,
        messageId: metadata.messageId
      }
    });

    console.log('✅ [TRACKING] File upload tracked successfully!', {
      userId,
      fileName: file.originalname,
      fileSize: file.size,
      businessUnit
    });
    
    logger.info('[trackFileUpload] File upload tracked', {
      userId,
      fileName: file.originalname,
      fileSize: file.size,
      businessUnit
    });
  } catch (error) {
    // Don't fail the upload if tracking fails
    console.error('❌ [TRACKING] Error tracking file upload:', error.message);
    logger.error('[trackFileUpload] Error tracking file upload:', error);
  }
}

/**
 * Middleware to track file deletions
 */
async function trackFileDelete(req, fileId, fileName, metadata = {}) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return;
    }

    const businessUnit = req.user?.businessUnit || 'Operations';

    await CompanyUsage.create({
      userId,
      sessionId: req.session?.id || `file-del-${Date.now()}`,
      businessUnit,
      userRole: req.user?.role || 'employee',
      model: 'file-delete',
      modelTier: 'standard',
      endpoint: req.path || '/api/files',
      requestTime: new Date(),
      success: true,
      cost: {
        input: 0,
        output: 0,
        total: 0
      },
      tokensUsed: {
        input: 0,
        output: 0,
        total: 0
      },
      metadata: {
        fileId,
        fileName,
        action: 'delete',
        source: metadata.source
      }
    });

    logger.info('[trackFileDelete] File deletion tracked', {
      userId,
      fileId,
      fileName
    });
  } catch (error) {
    logger.error('[trackFileDelete] Error tracking file deletion:', error);
  }
}

/**
 * Middleware to track RAG/document processing
 */
async function trackDocumentProcessing(req, documentInfo, metadata = {}) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return;
    }

    const businessUnit = req.user?.businessUnit || 'Operations';

    await CompanyUsage.create({
      userId,
      sessionId: req.session?.id || `rag-${Date.now()}`,
      businessUnit,
      userRole: req.user?.role || 'employee',
      model: metadata.embeddingModel || 'document-embedding',
      modelTier: 'standard',
      endpoint: '/api/rag/process',
      requestTime: new Date(),
      success: metadata.success !== false,
      cost: {
        input: 0,
        output: 0,
        total: metadata.cost || 0
      },
      tokensUsed: {
        input: 0,
        output: 0,
        total: metadata.tokens || 0
      },
      latency: metadata.latency || 0,
      metadata: {
        documentId: documentInfo.documentId,
        documentName: documentInfo.fileName,
        documentSize: documentInfo.fileSize,
        chunkCount: metadata.chunkCount,
        vectorStoreId: metadata.vectorStoreId,
        action: 'rag-process',
        processingTime: metadata.processingTime
      }
    });

    logger.info('[trackDocumentProcessing] Document processing tracked', {
      userId,
      documentId: documentInfo.documentId,
      chunkCount: metadata.chunkCount
    });
  } catch (error) {
    logger.error('[trackDocumentProcessing] Error tracking document processing:', error);
  }
}

module.exports = {
  trackFileUpload,
  trackFileDelete,
  trackDocumentProcessing
};
