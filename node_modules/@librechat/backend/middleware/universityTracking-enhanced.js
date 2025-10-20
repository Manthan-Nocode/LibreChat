// ENHANCED Company TRACKING MIDDLEWARE - FIXED VERSION
const { User } = require('../models');
const { CompanyUsage, CompanyHelpers } = require('../models/company');
const crypto = require('crypto');

// Cache for duplicate detection (in production, use Redis)
const promptCache = new Map();
const DUPLICATE_THRESHOLD = 2;
const CACHE_TTL = 60 * 60 * 1000; // 1 hour TTL

const trackCompanyUsage = async (req, res, next) => {
  // Only track for company users
  if (!req.user?.companyId) {
    return next();
  }

  const startTime = Date.now();

  // Store original response methods
  const originalJson = res.json;
  const originalSend = res.send;

  // Enhanced response handler with better model extraction
  const responseHandler = function(data) {
    const responseTime = Date.now() - startTime;
    
    // ENHANCED: Extract usage with better model detection
    const usage = extractUsageFromResponseEnhanced(data, req, responseTime);
    
    if (usage.model && usage.model !== 'unknown') {
      // Log successful model detection
      console.log(`[CompanyTracking] ✅ Model detected: "${usage.model}" from ${usage.endpoint || 'unknown endpoint'}`);
      
      // Track usage asynchronously
      setImmediate(() => trackUsageAsync(usage, req.user));
    } else {
      // Enhanced debugging for unknown models
      console.log(`[CompanyTracking] ❌ UNKNOWN MODEL DEBUG:`, {
        path: req.path,
        method: req.method,
        hasBody: !!req.body,
        bodyEndpoint: req.body?.endpoint,
        bodyModel: req.body?.model,
        hasData: !!data,
        dataKeys: data ? Object.keys(data) : [],
        dataModel: data?.model,
        hasUsage: !!data?.usage,
        userAgent: req.headers['user-agent']?.substring(0, 50)
      });
      
      // Still track but with enhanced debugging
      setImmediate(() => trackUsageAsync(usage, req.user));
    }

    return originalJson.call(this, data);
  };

  // Replace response methods
  res.json = responseHandler;
  res.send = function(data) {
    const responseTime = Date.now() - startTime;
    
    // Try to parse data if it's a string
    let parsedData;
    try {
      parsedData = typeof data === 'string' ? JSON.parse(data) : data;
    } catch (e) {
      parsedData = data;
    }
    
    if (parsedData && typeof parsedData === 'object') {
      const usage = extractUsageFromResponseEnhanced(parsedData, req, responseTime);
      
      if (usage.model && usage.model !== 'unknown') {
        console.log(`[CompanyTracking] ✅ Model detected in send: "${usage.model}"`);
        setImmediate(() => trackUsageAsync(usage, req.user));
      }
    }
    
    return originalSend.call(this, data);
  };

  next();
};

// ENHANCED EXTRACTION FUNCTION
function extractUsageFromResponseEnhanced(data, req, responseTime) {
  const endpoint = req.path;
  const method = req.method;
  
  console.log(`[CompanyTracking] 🔍 ENHANCED EXTRACTION for ${method} ${endpoint}`);
  
  // STEP 1: Determine endpoint type and model more aggressively
  let model = 'unknown';
  let endpointName = 'unknown';
  let endpointType = 'standard';
  let isOpenRouter = false;
  let isGroq = false;
  
  // Check for OpenRouter indicators (multiple sources)
  isOpenRouter = !!(
    req.body?.endpoint === 'custom' ||
    req.body?.endpointOption?.baseURL?.includes('openrouter.ai') ||
    req.body?.endpointOption?.name?.toLowerCase().includes('openrouter') ||
    req.headers?.['x-openrouter'] ||
    endpoint.includes('openrouter') ||
    (req.body?.endpointOption?.models && Object.keys(req.body.endpointOption.models).length > 10) // OpenRouter has many models
  );
  
  // Check for Groq indicators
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
  }
  
  console.log(`[CompanyTracking] 🎯 Endpoint Detection: OpenRouter=${isOpenRouter}, Groq=${isGroq}`);
  
  // STEP 2: Enhanced model extraction with multiple fallbacks
  const modelSources = [
    // Primary sources
    data?.model,
    req.body?.model,
    
    // OpenRouter specific sources
    req.body?.endpointOption?.model,
    req.body?.endpointOption?.modelDisplayLabel,
    req.body?.endpointOption?.titleModel,
    req.body?.endpointOption?.models?.default?.[0],
    
    // Response data sources
    data?.choices?.[0]?.model,
    data?.usage?.model,
    
    // Header sources
    req.headers['x-model'],
    req.headers['model'],
    
    // Query parameter sources
    req.query?.model,
    req.params?.model,
    
    // Nested endpoint option sources
    req.body?.endpointOption?.parameters?.model,
    req.body?.endpointOption?.config?.model
  ];
  
  console.log(`[CompanyTracking] 🔎 Model Sources:`, modelSources.filter(Boolean));
  
  // Find first valid model
  for (const source of modelSources) {
    if (source && typeof source === 'string' && source.trim() && source !== 'unknown') {
      model = source.trim();
      break;
    }
  }
  
  // STEP 3: Clean and normalize model name
  if (model && model !== 'unknown') {
    model = normalizeModelName(model);
    console.log(`[CompanyTracking] 🎯 Final model after normalization: "${model}"`);
  }
  
  // STEP 4: Extract tokens and cost with fallbacks
  let promptTokens = 0;
  let completionTokens = 0;
  let totalTokens = 0;
  
  if (data?.usage) {
    promptTokens = data.usage.prompt_tokens || data.usage.input_tokens || 0;
    completionTokens = data.usage.completion_tokens || data.usage.output_tokens || 0;
    totalTokens = data.usage.total_tokens || (promptTokens + completionTokens);
  }
  
  // Fallback token extraction from request
  if (totalTokens === 0 && req.body) {
    promptTokens = req.body.promptTokens || 0;
    completionTokens = req.body.completionTokens || 0;
    totalTokens = req.body.totalTokens || (promptTokens + completionTokens);
  }
  
  // STEP 5: Calculate cost
  const cost = calculateEnhancedCost(model, promptTokens, completionTokens, endpointType);
  
  // STEP 6: Extract content for duplicate detection
  let promptContent = '';
  if (req.body?.text) promptContent = req.body.text;
  else if (req.body?.message) promptContent = req.body.message;
  else if (req.body?.messages?.length) {
    promptContent = req.body.messages.map(m => m.content || '').join(' ');
  }
  
  const result = {
    model,
    endpoint: endpointName,
    endpointType,
    promptTokens,
    completionTokens,
    totalTokens,
    cost: cost,
    responseTime,
    timestamp: new Date(),
    status: data?.error ? 'error' : 'success',
    sessionId: req.headers['x-session-id'] || `session_${Date.now()}`,
    conversationId: req.body?.conversationId || req.query?.conversationId,
    messageId: req.body?.messageId || req.query?.messageId,
    promptContent,
    requestPath: endpoint,
    requestType: determineRequestType(endpoint, method)
  };
  
  console.log(`[CompanyTracking] 📋 Final extraction result:`, {
    model: result.model,
    endpoint: result.endpoint,
    endpointType: result.endpointType,
    tokens: result.totalTokens,
    cost: result.cost.total
  });
  
  return result;
}

// Enhanced model name normalization
function normalizeModelName(modelName) {
  if (!modelName || typeof modelName !== 'string') return 'unknown';
  
  let normalized = modelName.toLowerCase().trim();
  
  // Remove common prefixes/suffixes
  normalized = normalized.replace(/^(meta-llama\/|anthropic\/|openai\/|google\/|mistral\/)/i, '');
  normalized = normalized.replace(/(\-instruct|\-chat|\-text|\-base)$/i, '');
  
  // Handle OpenRouter model paths (org/model format)
  if (normalized.includes('/') && !normalized.startsWith('x-ai/')) {
    const parts = normalized.split('/');
    normalized = parts[parts.length - 1]; // Take the model name part
  }
  
  // Map common variations to standard names
  const modelMappings = {
    // Groq models
    'llama-3.1-70b-versatile': 'llama-3.1-70b',
    'llama-3.1-8b-instant': 'llama-3.1-8b',
    'llama2-70b-4096': 'llama-2-70b',
    'mixtral-8x7b-32768': 'mixtral-8x7b',
    'gemma-7b-it': 'gemma-7b',
    
    // OpenRouter variations
    'gpt-4-turbo-preview': 'gpt-4-turbo',
    'gpt-3.5-turbo-0125': 'gpt-3.5-turbo',
    'claude-3-opus-20240229': 'claude-3-opus',
    'claude-3-sonnet-20240229': 'claude-3-sonnet',
    'claude-3-haiku-20240307': 'claude-3-haiku',
    
    // Grok variations
    'grok-beta': 'x-ai/grok-beta',
    'grok': 'x-ai/grok-beta'
  };
  
  return modelMappings[normalized] || normalized;
}

// Enhanced cost calculation with better model pricing
function calculateEnhancedCost(model, inputTokens, outputTokens, endpointType) {
  const totalTokens = inputTokens + outputTokens;
  
  // OpenRouter and Groq typically have different pricing
  if (endpointType === 'openrouter' || endpointType === 'groq') {
    // Estimate based on token count for external providers
    let costPer1KTokens = 0.0002; // Default estimate
    
    if (model.includes('gpt-4')) costPer1KTokens = 0.03;
    else if (model.includes('claude-3-opus')) costPer1KTokens = 0.015;
    else if (model.includes('claude-3-sonnet')) costPer1KTokens = 0.003;
    else if (model.includes('llama') || model.includes('mixtral')) costPer1KTokens = 0.0006;
    else if (model.includes('gemma') || model.includes('groq')) costPer1KTokens = 0.0004;
    
    const estimatedCost = (totalTokens / 1000) * costPer1KTokens;
    
    return {
      input: (inputTokens / 1000) * costPer1KTokens * 0.8, // Input typically cheaper
      output: (outputTokens / 1000) * costPer1KTokens * 1.2, // Output more expensive
      total: estimatedCost,
      premium: 0,
      standard: estimatedCost
    };
  }
  
  // Use existing cost calculation for standard endpoints
  return CompanyHelpers?.calculateCost?.(model, inputTokens, outputTokens) || {
    input: 0, output: 0, total: 0, premium: 0, standard: 0
  };
}

function determineRequestType(endpoint, method) {
  if (endpoint.includes('/edit/')) return 'edit';
  if (endpoint.includes('/messages/')) return 'message';
  if (endpoint.includes('/assistants/')) return 'assistant';
  if (endpoint.includes('/agents/')) return 'agent';
  if (method === 'POST' && endpoint.includes('/conversations/')) return 'regenerate';
  if (endpoint.includes('/ask') || endpoint.includes('/chat')) return 'completion';
  return 'api_call';
}

// Rest of the existing functions...
async function trackUsageAsync(usage, user) {
  try {
    // Generate hash for duplicate detection
    const promptHash = generatePromptHash(usage, user);
    const isDuplicate = checkAndUpdateDuplicateCache(promptHash, user.id);

    // Adjust cost for duplicates
    const adjustedCost = isDuplicate ? {
      input: 0, output: 0, total: 0, premium: 0, standard: 0
    } : usage.cost;

    // Determine model tier
    let modelTier = 'cost-optimized';
    if (usage.endpointType === 'openrouter') {
      modelTier = 'openrouter';
    } else if (usage.model && typeof usage.model === 'string') {
      const premiumModels = ['gpt-4', 'gpt-5', 'claude-3-opus', 'claude-sonnet-4', 'x-ai/grok-beta'];
      if (premiumModels.some(pm => usage.model.includes(pm))) {
        modelTier = 'premium';
      }
    }

    // Map user role
    let userRole = 'student';
    if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') {
      userRole = 'admin';
    } else if (user.role === 'USER' && user.email) {
      if (user.email.includes('faculty') || user.email.includes('prof') || user.email.includes('teacher')) {
        userRole = 'faculty';
      }
    }

    const usageRecord = new CompanyUsage({
      userId: user.id,
      sessionId: usage.sessionId,
      conversationId: usage.conversationId,
      messageId: usage.messageId,
      model: usage.model,
      endpoint: usage.endpoint,
      endpointType: usage.endpointType,
      tokensUsed: {
        input: usage.promptTokens || 0,
        output: usage.completionTokens || 0,
        total: usage.totalTokens || 0
      },
      cost: adjustedCost,
      originalCost: usage.cost,
      isDuplicate: isDuplicate,
      promptHash: promptHash,
      modelTier: modelTier,
      department: user.department || 'general',
      userRole: userRole,
      requestTime: usage.timestamp,
      responseTime: new Date(),
      latency: usage.responseTime || 0,
      success: usage.status !== 'error',
      errorCode: usage.errorCode,
      requestPath: usage.requestPath,
      requestType: usage.requestType
    });

    await usageRecord.save();
    
    const costDisplay = isDuplicate ? '$0.000000 (duplicate)' : `$${adjustedCost.total.toFixed(6)}`;
    console.log(`[CompanyTracking] ✅ SAVED: ${usage.model} via ${usage.endpoint} - ${usage.totalTokens} tokens - ${costDisplay}`);

    // Update budget if not duplicate
    if (!isDuplicate && adjustedCost.total > 0) {
      await updateBudgetSpending(user.companyId, adjustedCost.total);
    }

  } catch (error) {
    console.error('[CompanyTracking] ❌ Error saving usage:', error);
  }
}

function generatePromptHash(usage, user) {
  const hashInput = `${user.id}:${usage.model}:${usage.promptContent || ''}`;
  return crypto.createHash('md5').update(hashInput).digest('hex');
}

function checkAndUpdateDuplicateCache(promptHash, userId) {
  const now = Date.now();
  const cacheKey = `${userId}:${promptHash}`;
  
  if (promptCache.has(cacheKey)) {
    const entry = promptCache.get(cacheKey);
    if (now - entry.firstSeen > CACHE_TTL) {
      promptCache.delete(cacheKey);
      promptCache.set(cacheKey, { firstSeen: now, count: 1 });
      return false;
    }
    entry.count++;
    return entry.count > DUPLICATE_THRESHOLD;
  } else {
    promptCache.set(cacheKey, { firstSeen: now, count: 1 });
    return false;
  }
}

async function updateBudgetSpending(companyId, amount) {
  try {
    const { CompanyBudget } = require('../models/company');
    const budget = await CompanyBudget.getCurrentBudget();
    if (budget) {
      await budget.recordSpending(amount, 'standard');
    }
  } catch (error) {
    console.error('Budget update error:', error);
  }
}

module.exports = { trackCompanyUsage };