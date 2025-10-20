const { logger } = require('~/config');
const { createTransaction, createStructuredTransaction } = require('./Transaction');
/**
 * Creates up to two transactions to record the spending of tokens.
 *
 * @function
 * @async
 * @param {Object} txData - Transaction data.
 * @param {mongoose.Schema.Types.ObjectId} txData.user - The user ID.
 * @param {String} txData.conversationId - The ID of the conversation.
 * @param {String} txData.model - The model name.
 * @param {String} txData.context - The context in which the transaction is made.
 * @param {EndpointTokenConfig} [txData.endpointTokenConfig] - The current endpoint token config.
 * @param {String} [txData.valueKey] - The value key (optional).
 * @param {Object} tokenUsage - The number of tokens used.
 * @param {Number} tokenUsage.promptTokens - The number of prompt tokens used.
 * @param {Number} tokenUsage.completionTokens - The number of completion tokens used.
 * @returns {Promise<void>} - Returns nothing.
 * @throws {Error} - Throws an error if there's an issue creating the transactions.
 */
const spendTokens = async (txData, tokenUsage) => {
  const { promptTokens, completionTokens } = tokenUsage;
  logger.debug(
    `[spendTokens] conversationId: ${txData.conversationId}${
      txData?.context ? ` | Context: ${txData?.context}` : ''
    } | Token usage: `,
    {
      promptTokens,
      completionTokens,
    },
  );
  let prompt, completion;
  try {
    if (promptTokens !== undefined) {
      prompt = await createTransaction({
        ...txData,
        tokenType: 'prompt',
        rawAmount: promptTokens === 0 ? 0 : -Math.max(promptTokens, 0),
      });
    }

    if (completionTokens !== undefined) {
      completion = await createTransaction({
        ...txData,
        tokenType: 'completion',
        rawAmount: completionTokens === 0 ? 0 : -Math.max(completionTokens, 0),
      });
    }

    if (prompt || completion) {
      logger.debug('[spendTokens] Transaction data record against balance:', {
        user: txData.user,
        prompt: prompt?.prompt,
        promptRate: prompt?.rate,
        completion: completion?.completion,
        completionRate: completion?.rate,
        balance: completion?.balance ?? prompt?.balance,
      });
    } else {
      logger.debug('[spendTokens] No transactions incurred against balance');
    }

    // ADDED: Track usage in CompanyUsage for university admin dashboard
    // This is called after transaction creation to not interfere with existing logic
    try {
      const { User } = require('./');
      const { CompanyUsage, CompanyHelpers } = require('./company');

      // Get user object to check companyId
      const user = await User.findById(txData.user).lean();

      if (user && user.companyId && (promptTokens > 0 || completionTokens > 0)) {
        // Calculate cost from transaction rates if available
        const promptCost = prompt?.rate ? (promptTokens * prompt.rate) : 0;
        const completionCost = completion?.rate ? (completionTokens * completion.rate) : 0;
        const totalCost = promptCost + completionCost;

        // Get model tier and user role using CompanyHelpers
        const modelTier = CompanyHelpers.getModelTier(txData.model || 'unknown');
        const userRole = CompanyHelpers.mapUserRole(user.role || 'employee');

        // Create CompanyUsage record with correct schema field names
        await CompanyUsage.create({
          userId: txData.user,
          sessionId: `session_${Date.now()}`,
          conversationId: txData.conversationId,
          model: txData.model || 'unknown',
          tokensUsed: {
            input: promptTokens || 0,
            output: completionTokens || 0,
            total: (promptTokens || 0) + (completionTokens || 0)
          },
          cost: {
            input: promptCost,
            output: completionCost,
            total: totalCost
          },
          modelTier: modelTier,
          businessUnit: user.businessUnit || user.department || 'general',
          userRole: userRole,
          requestTime: new Date(),
          responseTime: new Date(),
          latency: 0,
          success: true
        });

        logger.debug('[spendTokens] CompanyUsage tracked:', {
          user: txData.user,
          companyId: user.companyId,
          model: txData.model,
          tokens: (promptTokens || 0) + (completionTokens || 0),
          modelTier: modelTier,
          userRole: userRole
        });
      }
    } catch (companyTrackingErr) {
      // Don't throw - company tracking is supplementary and shouldn't break main flow
      logger.error('[spendTokens] CompanyUsage tracking error:', companyTrackingErr.message);
    }
  } catch (err) {
    logger.error('[spendTokens]', err);
  }
};

/**
 * Creates transactions to record the spending of structured tokens.
 *
 * @function
 * @async
 * @param {Object} txData - Transaction data.
 * @param {mongoose.Schema.Types.ObjectId} txData.user - The user ID.
 * @param {String} txData.conversationId - The ID of the conversation.
 * @param {String} txData.model - The model name.
 * @param {String} txData.context - The context in which the transaction is made.
 * @param {EndpointTokenConfig} [txData.endpointTokenConfig] - The current endpoint token config.
 * @param {String} [txData.valueKey] - The value key (optional).
 * @param {Object} tokenUsage - The number of tokens used.
 * @param {Object} tokenUsage.promptTokens - The number of prompt tokens used.
 * @param {Number} tokenUsage.promptTokens.input - The number of input tokens.
 * @param {Number} tokenUsage.promptTokens.write - The number of write tokens.
 * @param {Number} tokenUsage.promptTokens.read - The number of read tokens.
 * @param {Number} tokenUsage.completionTokens - The number of completion tokens used.
 * @returns {Promise<void>} - Returns nothing.
 * @throws {Error} - Throws an error if there's an issue creating the transactions.
 */
const spendStructuredTokens = async (txData, tokenUsage) => {
  const { promptTokens, completionTokens } = tokenUsage;
  logger.debug(
    `[spendStructuredTokens] conversationId: ${txData.conversationId}${
      txData?.context ? ` | Context: ${txData?.context}` : ''
    } | Token usage: `,
    {
      promptTokens,
      completionTokens,
    },
  );
  let prompt, completion;
  try {
    if (promptTokens) {
      const { input = 0, write = 0, read = 0 } = promptTokens;
      prompt = await createStructuredTransaction({
        ...txData,
        tokenType: 'prompt',
        inputTokens: -input,
        writeTokens: -write,
        readTokens: -read,
      });
    }

    if (completionTokens) {
      completion = await createTransaction({
        ...txData,
        tokenType: 'completion',
        rawAmount: -completionTokens,
      });
    }

    if (prompt || completion) {
      logger.debug('[spendStructuredTokens] Transaction data record against balance:', {
        user: txData.user,
        prompt: prompt?.prompt,
        promptRate: prompt?.rate,
        completion: completion?.completion,
        completionRate: completion?.rate,
        balance: completion?.balance ?? prompt?.balance,
      });
    } else {
      logger.debug('[spendStructuredTokens] No transactions incurred against balance');
    }

    // ADDED: Track usage in CompanyUsage for university admin dashboard
    try {
      const { User } = require('./');
      const { CompanyUsage, CompanyHelpers } = require('./company');

      const user = await User.findById(txData.user).lean();

      if (user && user.companyId) {
        const totalPromptTokens = (promptTokens?.input || 0) + (promptTokens?.write || 0) + (promptTokens?.read || 0);
        const totalCompletionTokens = completionTokens || 0;

        if (totalPromptTokens > 0 || totalCompletionTokens > 0) {
          const promptCost = prompt?.rate ? (totalPromptTokens * prompt.rate) : 0;
          const completionCost = completion?.rate ? (totalCompletionTokens * completion.rate) : 0;
          const totalCost = promptCost + completionCost;

          // Get model tier and user role using CompanyHelpers
          const modelTier = CompanyHelpers.getModelTier(txData.model || 'unknown');
          const userRole = CompanyHelpers.mapUserRole(user.role || 'employee');

          await CompanyUsage.create({
            userId: txData.user,
            sessionId: `session_${Date.now()}`,
            conversationId: txData.conversationId,
            model: txData.model || 'unknown',
            tokensUsed: {
              input: totalPromptTokens,
              output: totalCompletionTokens,
              total: totalPromptTokens + totalCompletionTokens
            },
            cost: {
              input: promptCost,
              output: completionCost,
              total: totalCost
            },
            modelTier: modelTier,
            businessUnit: user.businessUnit || user.department || 'general',
            userRole: userRole,
            requestTime: new Date(),
            responseTime: new Date(),
            latency: 0,
            success: true
          });

          logger.debug('[spendStructuredTokens] CompanyUsage tracked:', {
            user: txData.user,
            companyId: user.companyId,
            model: txData.model,
            tokens: totalPromptTokens + totalCompletionTokens,
            modelTier: modelTier,
            userRole: userRole
          });
        }
      }
    } catch (companyTrackingErr) {
      logger.error('[spendStructuredTokens] CompanyUsage tracking error:', companyTrackingErr.message);
    }
  } catch (err) {
    logger.error('[spendStructuredTokens]', err);
  }

  return { prompt, completion };
};

module.exports = { spendTokens, spendStructuredTokens };
