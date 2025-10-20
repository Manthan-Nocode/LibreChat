const { User } = require('../models');
const { CompanyUsage, CompanyHelpers } = require('../models/company');
const crypto = require('crypto');

// Cache for duplicate detection (in production, use Redis)
const promptCache = new Map();
const DUPLICATE_THRESHOLD = 2; // More than 2 attempts = count as one cost
const CACHE_TTL = 60 * 60 * 1000; // 1 hour TTL for cache entries

const trackCompanyUsage = async (req, res, next) => {
  const startTime = Date.now();

  // Store original res.json to intercept response
  const originalJson = res.json;
  const originalSend = res.send;

  // Track both json and send responses to catch all API calls
  const responseHandler = function(data) {
    // Check if user has companyId at response time (after auth middleware)
    if (!req.user?.companyId) {
      console.log('[CompanyTracking] Skipping response - no companyId for user:', req.user?.id || 'no user', 'path:', req.path);
      return originalJson.call(this, data);
    }

    console.log('[CompanyTracking] Tracking response for user:', req.user.id, 'on path:', req.path);

    // Calculate response time
    const responseTime = Date.now() - startTime;

    // Extract usage information from response
    const usage = extractUsageFromResponse(data, req, responseTime);

    if (usage) {
      console.log('[CompanyTracking] Usage extracted, saving...', { model: usage.model, tokens: usage.totalTokens });
      // Async usage tracking with duplicate detection (don't block response)
      trackUsageAsync(usage, req.user).catch(err => {
        console.error('Tracking error:', err);
      });
    } else {
      console.log('[CompanyTracking] No usage extracted from path:', req.path);
    }

    // Call original method
    return originalJson.call(this, data);
  };

  res.json = responseHandler;

  // Also intercept res.send for other response types
  res.send = function(data) {
    // Check if user has companyId at response time
    if (!req.user?.companyId) {
      return originalSend.call(this, data);
    }

    const responseTime = Date.now() - startTime;
    let parsedData = data;

    try {
      if (typeof data === 'string') {
        parsedData = JSON.parse(data);
      }
    } catch (e) {
      // If not JSON, create a basic usage record
      parsedData = { content: data };
    }

    const usage = extractUsageFromResponse(parsedData, req, responseTime);
    if (usage) {
      trackUsageAsync(usage, req.user).catch(err => {
        console.error('Tracking error:', err);
      });
    }

    return originalSend.call(this, data);
  };

  next();
};

async function trackUsageAsync(usage, user) {
  try {
    // Generate a hash of the prompt for duplicate detection
    const promptHash = generatePromptHash(usage, user);
    const isDuplicate = checkAndUpdateDuplicateCache(promptHash, user.id);
    
    // Adjust cost based on duplicate detection
    const adjustedCost = isDuplicate ? {
      input: 0,
      output: 0,
      total: 0
    } : usage.cost;

    // Determine model tier (ENHANCED for OpenRouter/Groq)
    let modelTier = 'cost-optimized'; // default
    if (usage.endpointType === 'openrouter') {
      modelTier = 'openrouter';
    } else if (usage.endpointType === 'groq') {
      modelTier = 'groq';
    } else if (usage.model && typeof usage.model === 'string') {
      const premiumModels = ['gpt-4', 'gpt-5', 'claude-3-opus', 'claude-sonnet-4', 'x-ai/grok-beta'];
      if (premiumModels.some(pm => usage.model.includes(pm))) {
        modelTier = 'premium';
      }
    }
    
    // Map user role properly
    let userRole = 'student'; // default
    if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') {
      userRole = 'admin';
    } else if (user.role === 'USER') {
      // Check if user email suggests faculty
      if (user.email && (user.email.includes('faculty') || user.email.includes('prof') || user.email.includes('teacher'))) {
        userRole = 'faculty';
      } else {
        userRole = 'student';
      }
    }

    // Skip saving if duplicate - just log and return
    if (isDuplicate) {
      console.log(`[CompanyTracking] ${usage.requestType || 'API'} call: ${usage.model} (${usage.endpoint}) - ${usage.totalTokens} tokens - $0.000000 (duplicate - not saved)`);
      return; // Don't save duplicates
    }

    const usageRecord = new CompanyUsage({
      userId: user.id,
      sessionId: usage.sessionId,
      conversationId: usage.conversationId || undefined, // Let it be undefined if not available
      messageId: usage.messageId || undefined,
      model: usage.model,
      endpoint: usage.endpoint || 'unknown',
      endpointType: usage.endpointType || 'standard',
      tokensUsed: {
        input: usage.promptTokens || 0,
        output: usage.completionTokens || 0,
        total: usage.totalTokens || 0
      },
      cost: adjustedCost,
      originalCost: usage.cost, // Keep original for analytics
      isDuplicate: false, // Only saving non-duplicates now
      promptHash: promptHash,
      modelTier: modelTier,
      businessUnit: user.businessUnit || 'general',
      userRole: userRole,
      requestTime: usage.timestamp || new Date(),
      responseTime: usage.timestamp || new Date(),
      latency: usage.responseTime || 0,
      success: usage.status !== 'error',
      errorCode: usage.errorCode,
      requestPath: usage.requestPath || 'unknown',
      requestType: usage.requestType || 'completion'
    });

    await usageRecord.save();

    console.log(`[CompanyTracking] ${usage.requestType || 'API'} call: ${usage.model} (${usage.endpoint}) - ${usage.totalTokens} tokens - $${usage.cost.total.toFixed(6)}`);

    // Update budget tracking if successful
    if (usageRecord.success) {
      await updateBudgetSpending(user.companyId, usageRecord.cost.total);
    }

  } catch (error) {
    console.error('Usage tracking error:', error);
    // Don't throw - usage tracking should not break the main request
  }
}

function generatePromptHash(usage, user) {
  // Create a hash based on user, model, and prompt content for duplicate detection
  const hashInput = `${user.id}:${usage.model}:${usage.promptContent || usage.messageContent || ''}`;
  return crypto.createHash('md5').update(hashInput).digest('hex');
}

function checkAndUpdateDuplicateCache(promptHash, userId) {
  const now = Date.now();
  const cacheKey = `${userId}:${promptHash}`;
  
  // Clean expired entries periodically
  if (Math.random() < 0.01) { // 1% chance to clean cache
    cleanExpiredCache();
  }
  
  if (promptCache.has(cacheKey)) {
    const entry = promptCache.get(cacheKey);
    
    // Check if entry is expired
    if (now - entry.firstSeen > CACHE_TTL) {
      promptCache.delete(cacheKey);
      promptCache.set(cacheKey, { firstSeen: now, count: 1 });
      return false;
    }
    
    // Increment count
    entry.count++;
    
    // If more than threshold, it's a duplicate
    return entry.count > DUPLICATE_THRESHOLD;
  } else {
    // First time seeing this prompt
    promptCache.set(cacheKey, { firstSeen: now, count: 1 });
    return false;
  }
}

function cleanExpiredCache() {
  const now = Date.now();
  for (const [key, entry] of promptCache.entries()) {
    if (now - entry.firstSeen > CACHE_TTL) {
      promptCache.delete(key);
    }
  }
}

function extractUsageFromResponse(data, req, responseTime) {
  // Extract usage information based on endpoint and response
  // Use originalUrl to get the full path (not just the relative path from route mount)
  const fullUrl = req.originalUrl || req.url;
  // Remove query string and normalize
  const endpoint = fullUrl.split('?')[0];
  const method = req.method;

  // Determine request type
  let requestType = 'completion';
  if (endpoint.includes('/edit/')) requestType = 'edit';
  else if (endpoint.includes('/messages/')) requestType = 'message';
  else if (endpoint.includes('/assistants/')) requestType = 'assistant';
  else if (endpoint.includes('/agents/')) requestType = 'agent';
  else if (method === 'POST' && endpoint.includes('/conversations/')) requestType = 'regenerate';

  // ONLY track actual AI model usage - NOT admin panel or other internal API calls
  // ONLY track POST requests (actual AI usage), not GET (retrieving data)
  const isAIModelUsage = method === 'POST' && (
      endpoint.includes('/api/edit/') ||
      endpoint.includes('/api/assistants/chat') ||
      endpoint.includes('/api/agents/chat') ||  // Only chat, not agent metadata
      endpoint.includes('/api/ask') ||
      endpoint.includes('/api/chat')
  );

  // DO NOT track admin panel or dashboard API calls
  const isInternalCall =
      endpoint.includes('/api/Company/admin') ||
      endpoint.includes('/dashboard') ||
      endpoint.includes('/analytics') ||
      endpoint.includes('/compliance');

  if (isAIModelUsage && !isInternalCall) {
    
    // ENHANCED: Determine endpoint type with multiple detection methods
    let isOpenRouter = false;
    let isGroq = false;
    let endpointName = 'unknown';
    let endpointType = 'standard';
    
    // Check for OpenRouter (multiple indicators)
    isOpenRouter = !!(
      req.body?.endpoint === 'custom' ||
      req.body?.endpointOption?.baseURL?.includes('openrouter.ai') ||
      req.body?.endpointOption?.name?.toLowerCase().includes('openrouter') ||
      req.headers?.['x-openrouter'] ||
      endpoint.includes('openrouter') ||
      (req.body?.endpointOption?.models && Object.keys(req.body.endpointOption.models).length > 10)
    );
    
    // Check for Groq
    isGroq = !!(
      req.body?.endpointOption?.baseURL?.includes('groq.com') ||
      req.body?.endpointOption?.name?.toLowerCase().includes('groq') ||
      req.body?.endpoint === 'groq' ||
      endpoint.includes('groq')
    );
    
    if (isOpenRouter) {
      endpointName = 'OpenRouter';
      endpointType = 'openrouter';
    } else if (isGroq) {
      endpointName = 'Groq';
      endpointType = 'groq';
    } else {
      endpointName = req.body?.endpoint || 'standard';
      endpointType = 'standard';
    }
    
    // ENHANCED: Model extraction with 12 fallback methods
    let model = 'unknown';
    
    const modelSources = [
      data?.model,
      req.body?.model,
      req.body?.endpointOption?.model,
      req.body?.endpointOption?.modelDisplayLabel,
      req.body?.endpointOption?.titleModel,
      req.body?.endpointOption?.models?.default?.[0],
      data?.choices?.[0]?.model,
      data?.usage?.model,
      req.headers['x-model'],
      req.query?.model,
      req.body?.endpointOption?.parameters?.model,
      req.body?.endpointOption?.config?.model
    ];
    
    // Find first valid model
    for (const source of modelSources) {
      if (source && typeof source === 'string' && source.trim() && source !== 'unknown') {
        model = source.trim().toLowerCase();
        break;
      }
    }
    
    // ENHANCED: Model normalization
    if (model && model !== 'unknown') {
      // Remove common prefixes
      model = model.replace(/^(meta-llama\/|anthropic\/|openai\/|google\/|mistral\/)/i, '');
      
      // Handle OpenRouter model paths
      if (model.includes('/') && !model.startsWith('x-ai/')) {
        const parts = model.split('/');
        model = parts[parts.length - 1];
      }
      
      // Map common variations
      const modelMappings = {
        'llama-3.1-70b-versatile': 'llama-3.1-70b',
        'llama-3.1-8b-instant': 'llama-3.1-8b',
        'mixtral-8x7b-32768': 'mixtral-8x7b',
        'gpt-4-turbo-preview': 'gpt-4-turbo',
        'claude-3-opus-20240229': 'claude-3-opus',
        'grok-beta': 'x-ai/grok-beta',
        'grok': 'x-ai/grok-beta'
      };
      
      model = modelMappings[model] || model;
      
      // Final cleanup
      if (model.includes('grok')) model = 'x-ai/grok-beta';
      else if (model.includes('claude-3.5-sonnet') || model.includes('claude-3-5-sonnet')) model = 'claude-3.5-sonnet';
      else if (model.includes('claude-haiku')) model = 'claude-3-haiku';
      else if (model.includes('gpt-4o-mini')) model = 'gpt-4o-mini';
      else if (model.includes('gpt-4o')) model = 'gpt-4o';
      else if (model.includes('gpt-4')) model = 'gpt-4';
      else if (model.includes('gpt-3.5')) model = 'gpt-3.5-turbo';
    }
    
    // Enhanced debugging (only log if model detected or debugging needed)
    if (model !== 'unknown') {
      console.log(`[CompanyTracking] ✅ Model detected: "${model}" via ${endpointName}`);
    } else {
      console.log('[CompanyTracking] ⚠️ Model unknown - Sources:', modelSources.filter(Boolean));
    }
    
    // Extract prompt content for duplicate detection
    let promptContent = '';
    if (req.body?.text) promptContent = req.body.text;
    else if (req.body?.message) promptContent = req.body.message;
    else if (req.body?.messages && Array.isArray(req.body.messages)) {
      promptContent = req.body.messages.map(m => m.content || '').join(' ');
    }
    else if (req.body?.content) promptContent = req.body.content;
    
    // Also check for message content in data
    let messageContent = '';
    if (data.text) messageContent = data.text;
    else if (data.content) messageContent = data.content;
    else if (data.choices?.[0]?.message?.content) messageContent = data.choices[0].message.content;
    else if (data.choices?.[0]?.text) messageContent = data.choices[0].text;
    
    // Extract tokens from various possible response formats
    let promptTokens = 0;
    let completionTokens = 0;
    let totalTokens = 0;
    
    if (data.usage) {
      promptTokens = data.usage.prompt_tokens || data.usage.input_tokens || 0;
      completionTokens = data.usage.completion_tokens || data.usage.output_tokens || 0;
      totalTokens = data.usage.total_tokens || (promptTokens + completionTokens) || 0;
    } else {
      // Fallback: estimate tokens from text content
      promptTokens = estimateTokens(promptContent);
      completionTokens = estimateTokens(messageContent);
      totalTokens = promptTokens + completionTokens;
    }

    return {
      sessionId: req.headers['x-session-id'] || `session_${Date.now()}`,
      conversationId: data.conversationId || req.body?.conversationId,
      messageId: data.messageId || data.id,
      model: model,
      endpoint: endpointName,
      endpointType: endpointType,
      promptTokens: promptTokens,
      completionTokens: completionTokens,
      totalTokens: totalTokens,
      promptContent: promptContent,
      messageContent: messageContent,
      cost: calculateCost(model, { 
        prompt_tokens: promptTokens, 
        completion_tokens: completionTokens, 
        total_tokens: totalTokens 
      }, isOpenRouter || isGroq),
      responseTime: responseTime,
      timestamp: new Date(),
      status: data.error ? 'error' : 'success',
      errorCode: data.error?.code,
      requestPath: endpoint,
      requestType: requestType
    };
  }

  return null;
}

function calculateCost(model, usage, isOpenRouter = false) {
  // OpenRouter pricing (approximate rates based on common models)
  const openRouterCostPerToken = {
    'gpt-4': 0.00003,
    'gpt-4-turbo': 0.00001,
    'gpt-4o': 0.000005,
    'gpt-4o-mini': 0.00000015,
    'gpt-3.5-turbo': 0.0000005,
    'claude-3.5-sonnet': 0.000003,
    'claude-3-haiku': 0.00000025,
    'claude-3-opus': 0.000015,
    'x-ai/grok-beta': 0.000005,
    'anthropic/claude-3.5-sonnet': 0.000003,
    'anthropic/claude-3-haiku': 0.00000025,
    'meta-llama/llama-3.1-8b-instruct': 0.00000018,
    'meta-llama/llama-3.1-70b-instruct': 0.00000088,
    'mistralai/mistral-7b-instruct': 0.00000013
  };

  // Standard pricing for other models
  const standardCostPerToken = {
    'gpt-4': 0.00006,
    'gpt-4-mini': 0.000002,
    'gpt-4o-mini': 0.000002,
    'claude-sonnet-4': 0.00008,
    'claude-haiku': 0.000002,
    'gemini-2.5-pro': 0.00006,
    'gemini-flash': 0.000002
  };

  const costPerToken = isOpenRouter ? openRouterCostPerToken : standardCostPerToken;
  
  // Try exact model match first, then fallback to partial match
  let rate = costPerToken[model];
  if (!rate) {
    // Try to find partial matches for models with prefixes/versions
    for (const [key, value] of Object.entries(costPerToken)) {
      if (model.toLowerCase().includes(key.toLowerCase()) || key.toLowerCase().includes(model.toLowerCase())) {
        rate = value;
        break;
      }
    }
  }
  
  // Default rate if no match found
  if (!rate) {
    rate = isOpenRouter ? 0.000001 : 0.00001; // Lower default rate for OpenRouter
  }

  const promptTokens = usage?.prompt_tokens || usage?.input_tokens || 0;
  const completionTokens = usage?.completion_tokens || usage?.output_tokens || 0;
  const totalTokens = usage?.total_tokens || (promptTokens + completionTokens) || 0;

  return {
    input: promptTokens * rate,
    output: completionTokens * rate,
    total: totalTokens * rate
  };
}

function estimateTokens(text) {
  if (!text) return 0;
  // Rough estimation: 1 token ≈ 0.75 words
  return Math.ceil(text.split(' ').length / 0.75);
}

async function updateBudgetSpending(companyId, cost) {
  const { CompanyBudget } = require('../models/company');

  try {
    const budget = await CompanyBudget.findOne({ companyId });
    if (!budget) return;

    budget.spent.total += cost;

    // Check alert thresholds
    const usagePercentage = (budget.spent.total / budget.allocations.total) * 100;

    // Update alerts
    budget.alerts.forEach(alert => {
      if (!alert.triggered && usagePercentage >= alert.threshold) {
        alert.triggered = true;
        alert.triggeredAt = new Date();
      }
    });

    // Update status
    if (usagePercentage >= 100) {
      budget.status = 'exceeded';
    } else if (usagePercentage >= 90) {
      budget.status = 'critical';
    } else if (usagePercentage >= 75) {
      budget.status = 'warning';
    }

    await budget.save();

  } catch (error) {
    console.error('Budget update error:', error);
  }
}

module.exports = { trackCompanyUsage };