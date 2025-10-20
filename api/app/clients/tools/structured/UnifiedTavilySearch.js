const { z } = require('zod');
const { tool } = require('@langchain/core/tools');
const { getApiKey } = require('./credentials');

/**
 * Unified Tavily Search Tool - Replaces 3-API system (SERP + Firecrawl + Jina)
 * This consolidates search, scraping, and reranking into a single reliable API call
 * to eliminate cascade failure risks and reduce complexity.
 */
function createUnifiedTavilySearchTool(fields = {}) {
  const envVar = 'TAVILY_API_KEY';
  const override = fields.override ?? false;
  const apiKey = fields.apiKey ?? getApiKey(envVar, override);
  const kwargs = fields?.kwargs ?? {};
  const { onSearchResults, onGetHighlights, logger } = fields;

  return tool(
    async (input) => {
      const { query, ...rest } = input;

      // Configure Tavily request with enhanced options to replace 3-API functionality
      const requestBody = {
        api_key: apiKey,
        query,
        search_depth: 'advanced', // Enhanced search quality (replaces reranking)
        include_answer: true,     // Structured answers
        include_raw_content: true, // Full content (replaces Firecrawl scraping)
        include_images: true,     // Rich media results
        max_results: 10,          // More comprehensive results
        ...rest,
        ...kwargs,
      };

      try {
        const response = await fetch('https://api.tavily.com/search', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody),
        });

        const json = await response.json();
        if (!response.ok) {
          throw new Error(`Tavily API request failed with status ${response.status}: ${json.error}`);
        }

        // Transform Tavily response to match LibreChat's expected format
        const transformedResults = {
          success: true,
          data: {
            organic: json.results?.map((result, index) => ({
              title: result.title || '',
              link: result.url || '',
              snippet: result.content || '',
              date: result.published_date || new Date().toISOString(),
              relevance: result.score || (1 - (index * 0.1)), // Simulate relevance scoring
              content: result.raw_content || result.content || '',
              processed: false, // Will be set to true when highlights are processed
            })) || [],
            
            // Include answer if available (enhanced search result)
            answerBox: json.answer ? {
              answer: json.answer,
              title: 'AI Generated Answer',
              snippet: json.answer,
            } : undefined,

            // Include images if available
            images: json.images?.map((img, index) => ({
              title: img.description || `Image ${index + 1}`,
              link: img.url || '',
              thumbnail: img.url || '',
              source: img.url || '',
            })) || [],
          }
        };

        // Call the search results callback if provided (for streaming)
        if (onSearchResults && typeof onSearchResults === 'function') {
          try {
            const runnableConfig = {
              toolCall: { id: `tavily_${Date.now()}`, name: 'web_search' },
              metadata: { 
                run_id: `search_${Date.now()}`, 
                thread_id: `thread_${Date.now()}` 
              }
            };
            onSearchResults(transformedResults, runnableConfig);
          } catch (callbackError) {
            logger?.warn('Search results callback failed:', callbackError);
          }
        }

        return JSON.stringify(transformedResults);

      } catch (error) {
        logger?.error('Unified Tavily search failed:', error);
        
        // Return error in expected format
        const errorResult = {
          success: false,
          error: error.message,
          data: {
            organic: [],
            images: [],
          }
        };

        return JSON.stringify(errorResult);
      }
    },
    {
      name: 'web_search',
      description: `
Unified web search tool powered by Tavily AI. Performs comprehensive web search with built-in content extraction and relevance ranking. 

This replaces the previous 3-API system (SERP + Firecrawl + Jina) with a single reliable API call that:
- Searches the web with advanced relevance algorithms
- Extracts full page content automatically  
- Provides structured answers and summaries
- Includes related images and media
- Eliminates cascade failure risks

Use this for any web search query to get comprehensive, reliable results.
      `.trim(),
      schema: z.object({
        query: z.string().min(1).describe('The search query string'),
        max_results: z
          .number()
          .min(1)
          .max(20)
          .optional()
          .describe('Maximum number of search results to return (default: 10)'),
        search_depth: z
          .enum(['basic', 'advanced'])
          .optional()
          .describe('Search depth - advanced provides higher quality results (default: advanced)'),
        include_answer: z
          .boolean()
          .optional()
          .describe('Include AI-generated answer summary (default: true)'),
        include_images: z
          .boolean()
          .optional()
          .describe('Include related images in results (default: true)'),
        topic: z
          .enum(['general', 'news', 'finance'])
          .optional()
          .describe('Search topic category for better results'),
        days: z
          .number()
          .min(1)
          .max(30)
          .optional()
          .describe('Limit results to past N days for news searches'),
      }),
    },
  );
}

module.exports = createUnifiedTavilySearchTool;