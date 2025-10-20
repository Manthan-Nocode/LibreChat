const { CompanyAudit } = require('../models/company');

/**
 * AI Activity Tracker Middleware
 *
 * Tracks all AI-related user activities for compliance:
 * - Chat requests/responses
 * - File uploads/downloads
 * - RAG queries
 * - Web searches
 * - Artifact creation
 * - Image generation
 * - Tool usage
 */

// Helper to extract request metadata
function extractRequestMetadata(req) {
  return {
    ipAddress: req.ip || req.connection.remoteAddress,
    userAgent: req.get('user-agent'),
    sessionId: req.session?.id || req.sessionID,
    requestId: req.id || req.headers['x-request-id']
  };
}

// Helper to get user info safely
function getUserInfo(req) {
  if (!req.user) return null;

  return {
    userId: req.user._id || req.user.id,
    userEmail: req.user.email,
    userRole: req.user.role,
    businessUnit: req.user.businessUnit || req.user.department
  };
}

/**
 * Track AI Chat Request
 * Call this when user sends a message to AI
 */
async function trackChatRequest(req, messageData) {
  try {
    const userInfo = getUserInfo(req);
    if (!userInfo) return;

    const requestMeta = extractRequestMetadata(req);

    await CompanyAudit.logEvent({
      action: 'ai_chat_request',
      resource: 'AI Chat',
      result: 'success',
      ...userInfo,
      ...requestMeta,
      details: `User sent message to ${messageData.model || 'AI'}`,
      metadata: {
        conversationId: messageData.conversationId,
        messageId: messageData.messageId,
        model: messageData.model,
        endpoint: messageData.endpoint,
        promptTokens: messageData.promptTokens,
        streaming: messageData.streaming || false,
        temperature: messageData.temperature,
        maxTokens: messageData.maxTokens,
        promptPreview: messageData.text ? messageData.text.substring(0, 200) : '',
        parentMessageId: messageData.parentMessageId,
        isRegeneration: messageData.isRegeneration || false
      },
      riskLevel: 'low',
      complianceFlags: ['ai_usage', 'data_processing']
    });
  } catch (error) {
    console.error('[AIActivityTracker] Error tracking chat request:', error);
  }
}

/**
 * Track AI Chat Response
 * Call this when AI responds to user
 */
async function trackChatResponse(req, responseData) {
  try {
    // Prefer pre-extracted model from universityTracking
    // This prevents Harvey -> gpt-4o-mini mislabeling bug
    const model = req._aiTrackingContext?.model || responseData?.model || 'unknown';
    const source = req._aiTrackingContext ? 'context' : 'fallback';
    
    console.log(`[AIActivityTracker] 📝 trackChatResponse called - model: ${model} (source: ${source})`);
    
    const userInfo = getUserInfo(req);
    if (!userInfo) {
      console.log('[AIActivityTracker] ⚠️ No user info, skipping chat response tracking');
      return;
    }

    console.log('[AIActivityTracker] ✅ Tracking chat response for user:', userInfo.userEmail);
    const requestMeta = extractRequestMetadata(req);

    await CompanyAudit.logEvent({
      action: 'ai_chat_response',
      resource: 'AI Chat',
      result: responseData.error ? 'error' : 'success',
      ...userInfo,
      ...requestMeta,
      details: responseData.error ? `AI response error: ${responseData.error}` : `AI responded successfully`,
      metadata: {
        conversationId: responseData.conversationId,
        messageId: responseData.messageId,
        model: model,  // ✅ Use pre-extracted model (consistent across logs)
        endpoint: responseData.endpoint,
        completionTokens: responseData.completionTokens,
        totalTokens: responseData.totalTokens,
        cost: responseData.cost,
        responseTime: responseData.responseTime,
        streaming: responseData.streaming || false,
        responsePreview: responseData.text ? responseData.text.substring(0, 200) : '',
        errorCode: responseData.errorCode
      },
      riskLevel: responseData.error ? 'medium' : 'low',
      complianceFlags: ['ai_usage', 'cost_tracking'],
      errorCode: responseData.errorCode
    });
  } catch (error) {
    console.error('[AIActivityTracker] Error tracking chat response:', error);
  }
}

/**
 * Track File Upload
 * Call this when user uploads a file
 */
async function trackFileUpload(req, fileData) {
  try {
    const userInfo = getUserInfo(req);
    if (!userInfo) return;

    const requestMeta = extractRequestMetadata(req);

    await CompanyAudit.logEvent({
      action: 'file_uploaded',
      resource: 'File Management',
      result: 'success',
      ...userInfo,
      ...requestMeta,
      details: `User uploaded file: ${fileData.fileName} (${(fileData.fileSize / 1024 / 1024).toFixed(2)} MB)`,
      metadata: {
        fileId: fileData.fileId || fileData.file_id,
        fileName: fileData.fileName || fileData.filename,
        fileSize: fileData.fileSize || fileData.bytes,
        fileType: fileData.fileType || fileData.type,
        mimeType: fileData.mimeType || fileData.type,
        storageLocation: fileData.source || 'local',
        uploadSource: fileData.uploadSource || 'chat',
        conversationId: fileData.conversationId,
        messageId: fileData.messageId
      },
      riskLevel: 'medium',
      complianceFlags: ['file_upload', 'data_privacy']
    });
  } catch (error) {
    console.error('[AIActivityTracker] Error tracking file upload:', error);
  }
}

/**
 * Track File Processing
 * Call this after file OCR/processing completes
 */
async function trackFileProcessing(req, processingData) {
  try {
    const userInfo = getUserInfo(req);
    if (!userInfo) return;

    const requestMeta = extractRequestMetadata(req);

    await CompanyAudit.logEvent({
      action: 'file_processed',
      resource: 'File Management',
      result: processingData.success ? 'success' : 'error',
      ...userInfo,
      ...requestMeta,
      details: processingData.success ?
        `File processed successfully: ${processingData.fileName}` :
        `File processing failed: ${processingData.error}`,
      metadata: {
        fileId: processingData.fileId,
        fileName: processingData.fileName,
        processingTime: processingData.processingTime,
        ocrPerformed: processingData.ocrPerformed || false,
        textExtracted: processingData.textExtracted || false,
        pagesProcessed: processingData.pagesProcessed || 0,
        errorMessage: processingData.error
      },
      riskLevel: 'low',
      complianceFlags: ['file_processing']
    });
  } catch (error) {
    console.error('[AIActivityTracker] Error tracking file processing:', error);
  }
}

/**
 * Track RAG Query
 * Call this when user performs document search
 */
async function trackRAGQuery(req, ragData) {
  try {
    const userInfo = getUserInfo(req);
    if (!userInfo) return;

    const requestMeta = extractRequestMetadata(req);

    await CompanyAudit.logEvent({
      action: 'rag_query_executed',
      resource: 'RAG System',
      result: 'success',
      ...userInfo,
      ...requestMeta,
      details: `RAG query executed: "${ragData.query}"`,
      metadata: {
        query: ragData.query,
        vectorDbType: ragData.vectorDbType || 'local',
        embeddingModel: ragData.embeddingModel,
        topK: ragData.topK || 5,
        documentsRetrieved: ragData.documentsRetrieved || 0,
        similarityScores: ragData.similarityScores || [],
        documentIds: ragData.documentIds || [],
        searchTime: ragData.searchTime,
        embeddingCost: ragData.embeddingCost || 0,
        conversationId: ragData.conversationId,
        messageId: ragData.messageId
      },
      riskLevel: 'low',
      complianceFlags: ['document_access', 'data_retrieval']
    });
  } catch (error) {
    console.error('[AIActivityTracker] Error tracking RAG query:', error);
  }
}

/**
 * Track Web Search
 * Call this when user performs web search
 */
async function trackWebSearch(req, searchData) {
  try {
    const userInfo = getUserInfo(req);
    if (!userInfo) return;

    const requestMeta = extractRequestMetadata(req);

    await CompanyAudit.logEvent({
      action: 'web_search_executed',
      resource: 'Web Search',
      result: 'success',
      ...userInfo,
      ...requestMeta,
      details: `Web search performed: "${searchData.query}"`,
      metadata: {
        query: searchData.query,
        searchEngine: searchData.searchEngine || 'tavily',
        resultsCount: searchData.resultsCount || 0,
        searchTime: searchData.searchTime,
        cost: searchData.cost || 0,
        cacheHit: searchData.cacheHit || false,
        urls: (searchData.urls || []).slice(0, 10), // Limit to first 10 URLs
        domains: searchData.domains || [],
        conversationId: searchData.conversationId,
        messageId: searchData.messageId
      },
      riskLevel: 'low',
      complianceFlags: ['external_access', 'web_search']
    });
  } catch (error) {
    console.error('[AIActivityTracker] Error tracking web search:', error);
  }
}

/**
 * Track Artifact Creation
 * Call this when AI generates an artifact
 */
async function trackArtifactCreation(req, artifactData) {
  try {
    const userInfo = getUserInfo(req);
    if (!userInfo) return;

    const requestMeta = extractRequestMetadata(req);

    await CompanyAudit.logEvent({
      action: 'artifact_created',
      resource: 'Artifacts',
      result: 'success',
      ...userInfo,
      ...requestMeta,
      details: `Artifact created: ${artifactData.type} artifact`,
      metadata: {
        artifactId: artifactData.artifactId,
        artifactType: artifactData.type,
        language: artifactData.language,
        linesOfCode: artifactData.content ? artifactData.content.split('\n').length : 0,
        characterCount: artifactData.content ? artifactData.content.length : 0,
        contentPreview: artifactData.content ? artifactData.content.substring(0, 200) : '',
        model: artifactData.model,
        generationTime: artifactData.generationTime,
        tokensUsed: artifactData.tokensUsed,
        cost: artifactData.cost,
        conversationId: artifactData.conversationId,
        messageId: artifactData.messageId
      },
      riskLevel: 'medium',
      complianceFlags: ['artifact_creation', 'content_generation']
    });
  } catch (error) {
    console.error('[AIActivityTracker] Error tracking artifact creation:', error);
  }
}

/**
 * Track Image Generation
 * Call this when DALL-E generates an image
 */
async function trackImageGeneration(req, imageData) {
  try {
    const userInfo = getUserInfo(req);
    if (!userInfo) return;

    const requestMeta = extractRequestMetadata(req);

    await CompanyAudit.logEvent({
      action: 'image_generated',
      resource: 'Image Generation',
      result: 'success',
      ...userInfo,
      ...requestMeta,
      details: `Image generated with DALL-E: ${imageData.size || '1024x1024'}`,
      metadata: {
        prompt: imageData.prompt,
        model: imageData.model || 'dall-e-3',
        size: imageData.size || '1024x1024',
        quality: imageData.quality || 'standard',
        style: imageData.style,
        revisedPrompt: imageData.revised_prompt,
        generationTime: imageData.generationTime,
        cost: imageData.cost || 0.08,
        imageUrl: imageData.url,
        conversationId: imageData.conversationId,
        messageId: imageData.messageId
      },
      riskLevel: 'medium',
      complianceFlags: ['image_generation', 'cost_tracking']
    });
  } catch (error) {
    console.error('[AIActivityTracker] Error tracking image generation:', error);
  }
}

/**
 * Track Tool Execution
 * Call this when a tool/plugin is executed
 */
async function trackToolExecution(req, toolData) {
  try {
    const userInfo = getUserInfo(req);
    if (!userInfo) return;

    const requestMeta = extractRequestMetadata(req);

    await CompanyAudit.logEvent({
      action: 'tool_executed',
      resource: 'Tools & Plugins',
      result: toolData.success ? 'success' : 'error',
      ...userInfo,
      ...requestMeta,
      details: `Tool executed: ${toolData.toolName}`,
      metadata: {
        toolName: toolData.toolName,
        toolType: toolData.toolType || 'builtin',
        inputPreview: toolData.input ? String(toolData.input).substring(0, 200) : '',
        outputPreview: toolData.output ? String(toolData.output).substring(0, 200) : '',
        executionTime: toolData.executionTime,
        success: toolData.success,
        errorMessage: toolData.errorMessage,
        cost: toolData.cost || 0,
        conversationId: toolData.conversationId,
        messageId: toolData.messageId
      },
      riskLevel: 'low',
      complianceFlags: ['tool_usage']
    });
  } catch (error) {
    console.error('[AIActivityTracker] Error tracking tool execution:', error);
  }
}

/**
 * Track Conversation Management
 * Call this for conversation create/rename/delete
 */
async function trackConversationAction(req, action, convData) {
  try {
    const userInfo = getUserInfo(req);
    if (!userInfo) return;

    const requestMeta = extractRequestMetadata(req);

    const actionMap = {
      create: 'ai_conversation_created',
      rename: 'ai_conversation_renamed',
      delete: 'ai_conversation_deleted',
      archive: 'ai_conversation_archived'
    };

    await CompanyAudit.logEvent({
      action: actionMap[action] || 'ai_conversation_created',
      resource: 'Conversations',
      result: 'success',
      ...userInfo,
      ...requestMeta,
      details: `Conversation ${action}: ${convData.title || 'New Conversation'}`,
      metadata: {
        conversationId: convData.conversationId,
        title: convData.title,
        model: convData.model,
        endpoint: convData.endpoint
      },
      riskLevel: 'low',
      complianceFlags: ['conversation_management']
    });
  } catch (error) {
    console.error('[AIActivityTracker] Error tracking conversation action:', error);
  }
}

module.exports = {
  trackChatRequest,
  trackChatResponse,
  trackFileUpload,
  trackFileProcessing,
  trackRAGQuery,
  trackWebSearch,
  trackArtifactCreation,
  trackImageGeneration,
  trackToolExecution,
  trackConversationAction
};
