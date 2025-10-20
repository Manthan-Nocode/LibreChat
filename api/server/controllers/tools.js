const { nanoid } = require('nanoid');
const { EnvVar } = require('@librechat/agents');
const { logger } = require('@librechat/data-schemas');
const { checkAccess, loadWebSearchAuth } = require('@librechat/api');
const {
  Tools,
  AuthType,
  Permissions,
  ToolCallTypes,
  PermissionTypes,
} = require('librechat-data-provider');
const { processFileURL, uploadImageBuffer } = require('~/server/services/Files/process');
const { processCodeOutput } = require('~/server/services/Files/Code/process');
const { createToolCall, getToolCallsByConvo } = require('~/models/ToolCall');
const { loadAuthValues } = require('~/server/services/Tools/credentials');
const { loadTools } = require('~/app/clients/tools/util');
const { getRoleByName } = require('~/models/Role');
const { getMessage } = require('~/models/Message');

// ENHANCED: Import company tracking for tool usage
const { CompanyUsage } = require('~/models/company');

const fieldsMap = {
  [Tools.execute_code]: [EnvVar.CODE_API_KEY],
};

const toolAccessPermType = {
  [Tools.execute_code]: PermissionTypes.RUN_CODE,
};

// ENHANCED: Tool usage tracking for university system
async function trackToolUsage({
  user,
  toolId,
  toolName,
  args,
  result,
  executionTime,
  messageId,
  conversationId,
  timestamp
}) {
  try {
    // Determine tool type and model information
    let model = 'unknown';
    let endpointType = 'tool';
    let endpoint = toolName || toolId;
    
    // Map common tools to model/endpoint info
    const toolMappings = {
      'web_search': {
        model: 'tavily-search',
        endpoint: 'Tavily Web Search',
        endpointType: 'tavily'
      },
      'tavily_search_results_json': {
        model: 'tavily-search',
        endpoint: 'Tavily Search',
        endpointType: 'tavily'
      },
      'execute_code': {
        model: 'code-execution',
        endpoint: 'Code Interpreter',
        endpointType: 'code'
      },
      'dalle': {
        model: 'dall-e-3',
        endpoint: 'DALL-E',
        endpointType: 'image-generation'
      },
      'stable-diffusion': {
        model: 'stable-diffusion',
        endpoint: 'Stable Diffusion',
        endpointType: 'image-generation'
      },
      'wolfram': {
        model: 'wolfram-alpha',
        endpoint: 'Wolfram Alpha',
        endpointType: 'computation'
      }
    };
    
    const mapping = toolMappings[toolId] || toolMappings[toolName];
    if (mapping) {
      model = mapping.model;
      endpoint = mapping.endpoint;
      endpointType = mapping.endpointType;
    }
    
    // Estimate tokens based on input/output content
    const inputText = JSON.stringify(args || {});
    const outputText = typeof result?.content === 'string' ? result.content : JSON.stringify(result || {});
    
    const inputTokens = Math.ceil(inputText.length / 4); // Rough estimate: 4 chars per token
    const outputTokens = Math.ceil(outputText.length / 4);
    const totalTokens = inputTokens + outputTokens;
    
    // Estimate cost based on tool type
    let estimatedCost = 0;
    if (endpointType === 'tavily') {
      estimatedCost = 0.0025; // ~$0.0025 per search
    } else if (endpointType === 'image-generation') {
      estimatedCost = 0.040; // ~$0.04 per image
    } else if (endpointType === 'code') {
      estimatedCost = totalTokens * 0.000002; // Similar to gpt-4o-mini
    } else if (endpointType === 'computation') {
      estimatedCost = 0.0050; // ~$0.005 per computation
    } else {
      estimatedCost = totalTokens * 0.000001; // Generic tool cost
    }
    
    // Determine model tier
    let modelTier = 'tool';
    if (endpointType === 'tavily') modelTier = 'tavily';
    else if (endpointType === 'image-generation') modelTier = 'premium';
    else if (endpointType === 'code') modelTier = 'premium';
    else if (endpointType === 'computation') modelTier = 'premium';
    
    // Map user role
    let userRole = 'student';
    if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') {
      userRole = 'admin';
    } else if (user.role === 'USER' && user.email) {
      if (user.email.includes('faculty') || user.email.includes('prof') || user.email.includes('teacher')) {
        userRole = 'faculty';
      }
    }
    
    // Create usage record
    const usageRecord = new CompanyUsage({
      userId: user.id,
      sessionId: `tool_session_${Date.now()}`,
      conversationId: conversationId || undefined,
      messageId: messageId || undefined,
      model: model,
      endpoint: endpoint,
      endpointType: endpointType,
      tokensUsed: {
        input: inputTokens,
        output: outputTokens,
        total: totalTokens
      },
      cost: {
        input: estimatedCost * 0.4, // 40% for input processing
        output: estimatedCost * 0.6, // 60% for output generation
        total: estimatedCost,
        premium: modelTier === 'premium' ? estimatedCost : 0,
        standard: modelTier !== 'premium' ? estimatedCost : 0
      },
      modelTier: modelTier,
      department: user.department || 'general',
      userRole: userRole,
      requestTime: timestamp,
      responseTime: new Date(),
      latency: executionTime,
      success: !!(result && !result.error),
      errorCode: result?.error ? 'TOOL_ERROR' : null,
      requestPath: `/agents/tools/${toolId}/call`,
      requestType: 'tool_call'
    });
    
    await usageRecord.save();
    
    console.log(`[UniversityTracking] ✅ TOOL TRACKED: ${endpoint} (${model}) - ${totalTokens} tokens - $${estimatedCost.toFixed(6)} - ${executionTime}ms`);
    
  } catch (error) {
    console.error('[UniversityTracking] ❌ Error tracking tool usage:', error);
  }
}

/**
 * Verifies web search authentication, ensuring each category has at least
 * one fully authenticated service.
 *
 * @param {ServerRequest} req - The request object
 * @param {ServerResponse} res - The response object
 * @returns {Promise<void>} A promise that resolves when the function has completed
 */
const verifyWebSearchAuth = async (req, res) => {
  try {
    const userId = req.user.id;
    /** @type {TCustomConfig['webSearch']} */
    const webSearchConfig = req.app.locals?.webSearch || {};
    const result = await loadWebSearchAuth({
      userId,
      loadAuthValues,
      webSearchConfig,
      throwError: false,
    });

    return res.status(200).json({
      authenticated: result.authenticated,
      authTypes: result.authTypes,
    });
  } catch (error) {
    console.error('Error in verifyWebSearchAuth:', error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * @param {ServerRequest} req - The request object, containing information about the HTTP request.
 * @param {ServerResponse} res - The response object, used to send back the desired HTTP response.
 * @returns {Promise<void>} A promise that resolves when the function has completed.
 */
const verifyToolAuth = async (req, res) => {
  try {
    const { toolId } = req.params;
    if (toolId === Tools.web_search) {
      return await verifyWebSearchAuth(req, res);
    }
    const authFields = fieldsMap[toolId];
    if (!authFields) {
      res.status(404).json({ message: 'Tool not found' });
      return;
    }
    let result;
    try {
      result = await loadAuthValues({
        userId: req.user.id,
        authFields,
        throwError: false,
      });
    } catch (error) {
      logger.error('Error loading auth values', error);
      res.status(200).json({ authenticated: false, message: AuthType.USER_PROVIDED });
      return;
    }
    let isUserProvided = false;
    for (const field of authFields) {
      if (!result[field]) {
        res.status(200).json({ authenticated: false, message: AuthType.USER_PROVIDED });
        return;
      }
      if (!isUserProvided && process.env[field] !== result[field]) {
        isUserProvided = true;
      }
    }
    res.status(200).json({
      authenticated: true,
      message: isUserProvided ? AuthType.USER_PROVIDED : AuthType.SYSTEM_DEFINED,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * @param {ServerRequest} req - The request object, containing information about the HTTP request.
 * @param {ServerResponse} res - The response object, used to send back the desired HTTP response.
 * @param {NextFunction} next - The next middleware function to call.
 * @returns {Promise<void>} A promise that resolves when the function has completed.
 */
const callTool = async (req, res) => {
  try {
    const { toolId = '' } = req.params;
    if (!fieldsMap[toolId]) {
      logger.warn(`[${toolId}/call] User ${req.user.id} attempted call to invalid tool`);
      res.status(404).json({ message: 'Tool not found' });
      return;
    }

    const { partIndex, blockIndex, messageId, conversationId, ...args } = req.body;
    if (!messageId) {
      logger.warn(`[${toolId}/call] User ${req.user.id} attempted call without message ID`);
      res.status(400).json({ message: 'Message ID required' });
      return;
    }

    const message = await getMessage({ user: req.user.id, messageId });
    if (!message) {
      logger.debug(`[${toolId}/call] User ${req.user.id} attempted call with invalid message ID`);
      res.status(404).json({ message: 'Message not found' });
      return;
    }
    logger.debug(`[${toolId}/call] User: ${req.user.id}`);
    let hasAccess = true;
    if (toolAccessPermType[toolId]) {
      hasAccess = await checkAccess({
        user: req.user,
        permissionType: toolAccessPermType[toolId],
        permissions: [Permissions.USE],
        getRoleByName,
      });
    }
    if (!hasAccess) {
      logger.warn(
        `[${toolAccessPermType[toolId]}] Forbidden: Insufficient permissions for User ${req.user.id}: ${Permissions.USE}`,
      );
      return res.status(403).json({ message: 'Forbidden: Insufficient permissions' });
    }
    const { loadedTools } = await loadTools({
      user: req.user.id,
      tools: [toolId],
      functions: true,
      options: {
        req,
        returnMetadata: true,
        processFileURL,
        uploadImageBuffer,
        fileStrategy: req.app.locals.fileStrategy,
      },
    });

    const tool = loadedTools[0];
    const toolCallId = `${req.user.id}_${nanoid()}`;
    
    // ENHANCED: Track tool usage start time for university tracking
    const toolStartTime = Date.now();
    
    const result = await tool.invoke({
      args,
      name: toolId,
      id: toolCallId,
      type: ToolCallTypes.TOOL_CALL,
    });

    // ENHANCED: Track company tool usage after execution
    if (req.user?.companyId) {
      const toolEndTime = Date.now();
      setImmediate(() => {
        trackToolUsage({
          user: req.user,
          toolId,
          toolName: tool.metadata?.name || toolId,
          args,
          result,
          executionTime: toolEndTime - toolStartTime,
          messageId,
          conversationId,
          timestamp: new Date()
        }).catch(error => {
          console.error('[UniversityTracking] Tool tracking error:', error);
        });
      });
    }

    const { content, artifact } = result;
    const toolCallData = {
      toolId,
      messageId,
      partIndex,
      blockIndex,
      conversationId,
      result: content,
      user: req.user.id,
    };

    if (!artifact || !artifact.files || toolId !== Tools.execute_code) {
      createToolCall(toolCallData).catch((error) => {
        logger.error(`Error creating tool call: ${error.message}`);
      });
      return res.status(200).json({
        result: content,
      });
    }

    const artifactPromises = [];
    for (const file of artifact.files) {
      const { id, name } = file;
      artifactPromises.push(
        (async () => {
          const fileMetadata = await processCodeOutput({
            req,
            id,
            name,
            apiKey: tool.apiKey,
            messageId,
            toolCallId,
            conversationId,
            session_id: artifact.session_id,
          });

          if (!fileMetadata) {
            return null;
          }

          return fileMetadata;
        })().catch((error) => {
          logger.error('Error processing code output:', error);
          return null;
        }),
      );
    }
    const attachments = await Promise.all(artifactPromises);
    toolCallData.attachments = attachments;
    createToolCall(toolCallData).catch((error) => {
      logger.error(`Error creating tool call: ${error.message}`);
    });
    res.status(200).json({
      result: content,
      attachments,
    });
  } catch (error) {
    logger.error('Error calling tool', error);
    res.status(500).json({ message: 'Error calling tool' });
  }
};

const getToolCalls = async (req, res) => {
  try {
    const { conversationId } = req.query;
    const toolCalls = await getToolCallsByConvo(conversationId, req.user.id);
    res.status(200).json(toolCalls);
  } catch (error) {
    logger.error('Error getting tool calls', error);
    res.status(500).json({ message: 'Error getting tool calls' });
  }
};

module.exports = {
  callTool,
  getToolCalls,
  verifyToolAuth,
};
