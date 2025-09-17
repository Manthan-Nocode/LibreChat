const fs = require('fs');
const path = require('path');

// Files that need to be updated with their correct relative paths
const fileMappings = [
  // Root level files
  { file: './db/indexSync.js', relativePath: '../cache' },
  { file: './models/balanceMethods.js', relativePath: '../cache' },
  { file: './models/Role.js', relativePath: '../cache' },
  { file: './strategies/openidStrategy.js', relativePath: '../cache' },
  
  // server/controllers level
  { file: './server/controllers/agents/errors.js', relativePath: '../../cache' },
  { file: './server/controllers/assistants/chatV1.js', relativePath: '../../cache' },
  { file: './server/controllers/assistants/chatV2.js', relativePath: '../../cache' },
  { file: './server/controllers/assistants/errors.js', relativePath: '../../cache' },
  { file: './server/controllers/ModelController.js', relativePath: '../../cache' },
  { file: './server/controllers/OverrideController.js', relativePath: '../../cache' },
  { file: './server/controllers/PluginController.js', relativePath: '../../cache' },
  
  // server/middleware level
  { file: './server/middleware/abortMiddleware.js', relativePath: '../../cache' },
  { file: './server/middleware/abortRun.js', relativePath: '../../cache' },
  { file: './server/middleware/concurrentLimiter.js', relativePath: '../../cache' },
  { file: './server/middleware/uaParser.js', relativePath: '../../cache' },
  { file: './server/middleware/validateModel.js', relativePath: '../../cache' },
  
  // server/middleware/validate level
  { file: './server/middleware/validate/convoAccess.js', relativePath: '../../../cache' },
  
  // server/middleware/limiters level
  { file: './server/middleware/limiters/forkLimiters.js', relativePath: '../../../cache' },
  { file: './server/middleware/limiters/importLimiters.js', relativePath: '../../../cache' },
  { file: './server/middleware/limiters/loginLimiter.js', relativePath: '../../../cache' },
  { file: './server/middleware/limiters/messageLimiters.js', relativePath: '../../../cache' },
  { file: './server/middleware/limiters/registerLimiter.js', relativePath: '../../../cache' },
  { file: './server/middleware/limiters/resetPasswordLimiter.js', relativePath: '../../../cache' },
  { file: './server/middleware/limiters/sttLimiters.js', relativePath: '../../../cache' },
  { file: './server/middleware/limiters/toolCallLimiter.js', relativePath: '../../../cache' },
  { file: './server/middleware/limiters/ttsLimiters.js', relativePath: '../../../cache' },
  { file: './server/middleware/limiters/uploadLimiters.js', relativePath: '../../../cache' },
  { file: './server/middleware/limiters/verifyEmailLimiter.js', relativePath: '../../../cache' },
  
  // server/routes level
  { file: './server/routes/actions.js', relativePath: '../../cache' },
  { file: './server/routes/config.js', relativePath: '../../cache' },
  { file: './server/routes/convos.js', relativePath: '../../cache' },
  { file: './server/routes/files/files.js', relativePath: '../../../cache' },
  { file: './server/routes/files/speech/tts.js', relativePath: '../../../cache' },
  { file: './server/routes/mcp.js', relativePath: '../../cache' },
  
  // server/services level
  { file: './server/services/ActionService.js', relativePath: '../../cache' },
  { file: './server/services/GraphApiService.js', relativePath: '../../cache' },
  { file: './server/services/GraphTokenService.js', relativePath: '../../cache' },
  { file: './server/services/MCP.js', relativePath: '../../cache' },
  { file: './server/services/ModelService.js', relativePath: '../../cache' },
  { file: './server/services/Runs/handle.js', relativePath: '../../cache' },
  { file: './server/services/socialLogins.js', relativePath: '../../cache' },
  
  // server/services/Config level
  { file: './server/services/Config/getCachedTools.js', relativePath: '../../../cache' },
  { file: './server/services/Config/getCustomConfig.js', relativePath: '../../../cache' },
  { file: './server/services/Config/getEndpointsConfig.js', relativePath: '../../../cache' },
  { file: './server/services/Config/loadCustomConfig.js', relativePath: '../../../cache' },
  { file: './server/services/Config/mcpToolsCache.js', relativePath: '../../../cache' },
  
  // server/services/Endpoints level
  { file: './server/services/Endpoints/agents/initialize.js', relativePath: '../../../cache' },
  { file: './server/services/Endpoints/agents/title.js', relativePath: '../../../cache' },
  { file: './server/services/Endpoints/anthropic/title.js', relativePath: '../../../cache' },
  { file: './server/services/Endpoints/assistants/title.js', relativePath: '../../../cache' },
  { file: './server/services/Endpoints/custom/initialize.js', relativePath: '../../../cache' },
  { file: './server/services/Endpoints/google/title.js', relativePath: '../../../cache' },
  { file: './server/services/Endpoints/openAI/title.js', relativePath: '../../../cache' },
  
  // server/services/Files level
  { file: './server/services/Files/Audio/streamAudio.js', relativePath: '../../../cache' },
  
  // server/utils/import level
  { file: './server/utils/import/importers.js', relativePath: '../../../cache' }
];

console.log('Fixing cache imports...');

let fixedCount = 0;
let errorCount = 0;

fileMappings.forEach(({ file, relativePath }) => {
  try {
    if (fs.existsSync(file)) {
      let content = fs.readFileSync(file, 'utf8');
      
      // Replace ~/cache imports with the correct relative path
      const originalContent = content;
      content = content.replace(/require\(['"]~\/cache['"]\)/g, `require('${relativePath}')`);
      
      if (content !== originalContent) {
        fs.writeFileSync(file, content, 'utf8');
        console.log(`Fixed: ${file}`);
        fixedCount++;
      }
    } else {
      console.log(`File not found: ${file}`);
      errorCount++;
    }
  } catch (error) {
    console.error(`Error processing ${file}:`, error.message);
    errorCount++;
  }
});

console.log(`\nSummary:`);
console.log(`Fixed: ${fixedCount} files`);
console.log(`Errors: ${errorCount} files`);
console.log('Done!');