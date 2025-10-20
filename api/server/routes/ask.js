const express = require('express');
const { requireJwtAuth } = require('~/server/middleware');
const router = express.Router();

// Apply JWT authentication middleware
router.use(requireJwtAuth);

/**
 * @route POST /groq
 * @desc Handle Groq AI requests with usage tracking
 * @access Private (requires authentication)
 */
router.post('/groq', async (req, res) => {
  try {
    // This is a placeholder - you'll need to implement the actual Groq API logic
    console.log('Groq API request received from user:', req.user?.id);
    console.log('Company ID:', req.user?.companyId);
    
    // Simulate processing time
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Return a mock response for now
    const response = {
      id: 'chatcmpl-mock-123',
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: 'groq-model',
      choices: [{
        index: 0,
        message: {
          role: 'assistant',
          content: 'This is a mock response from the /api/ask/groq endpoint. User tracking should now work!'
        },
        finish_reason: 'stop'
      }],
      usage: {
        prompt_tokens: 10,
        completion_tokens: 20,
        total_tokens: 30
      }
    };
    
    res.json(response);
  } catch (error) {
    console.error('Error in /api/ask/groq:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;