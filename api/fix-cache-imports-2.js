const fs = require('fs');
const path = require('path');

const filesToFix = [
  'server/middleware/limiters/resetPasswordLimiter.js',
  'server/middleware/limiters/verifyEmailLimiter.js',
  'server/middleware/limiters/toolCallLimiter.js',
  'server/middleware/limiters/sttLimiters.js',
  'server/middleware/limiters/uploadLimiters.js',
  'server/middleware/limiters/messageLimiters.js',
  'server/middleware/limiters/registerLimiter.js',
  'server/middleware/limiters/ttsLimiters.js',
  'server/middleware/concurrentLimiter.js'
];

filesToFix.forEach(file => {
  const filePath = path.join(__dirname, file);
  if (fs.existsSync(filePath)) {
    let content = fs.readFileSync(filePath, 'utf8');
    
    // Replace cache imports
    content = content.replace(
      /require\(['"]~\/cache['"]\)/g,
      "require('cache')"
    );
    
    // Also handle destructured imports
    content = content.replace(
      /const \{([^}]+)\} = require\(['"]~\/cache['"]\)/g,
      "const cache = require('cache')"
    );
    
    fs.writeFileSync(filePath, content);
    console.log(`Fixed: ${file}`);
  } else {
    console.log(`Not found: ${file}`);
  }
});

console.log('Done fixing cache imports');