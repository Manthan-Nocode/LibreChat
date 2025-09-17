const fs = require('fs');
const path = require('path');

// Directory containing university routes
const routesDir = path.join(__dirname, '..', 'api', 'routes', 'university');

// Get all JavaScript files in the directory
const routeFiles = fs.readdirSync(routesDir).filter(file => file.endsWith('.js'));

console.log('Fixing university routes syntax errors...\n');

let fixedCount = 0;

routeFiles.forEach(file => {
  const filePath = path.join(routesDir, file);
  let content = fs.readFileSync(filePath, 'utf8');
  
  const originalContent = content;
  
  // Fix 1: Add requireRole to imports if missing
  if (content.includes('requireRole') && !content.includes('requireRole')) {
    content = content.replace(
      /const \{ authenticateRequest([^}]+) \} = require\('\.\.\/\.\.\/server\/middleware'\);/,
      'const { authenticateRequest$1, requireRole } = require(\'../../server/middleware\');'
    );
  }
  
  // Fix 2: Fix missing quotes in role arrays
  content = content.replace(
    /requireRole\(\[([A-Z_]+)'\s*,\s*'([A-Z_]+)\]\)/g,
    'requireRole([\'$1\', \'$2\'])'
  );
  
  // Fix 3: Fix single role without quotes
  content = content.replace(
    /requireRole\(\[([A-Z_]+)\]\)/g,
    'requireRole([\'$1\'])'
  );
  
  // Write back if changed
  if (content !== originalContent) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`✅ Fixed ${file}`);
    fixedCount++;
  } else {
    console.log(`ℹ️  No fixes needed for ${file}`);
  }
});

console.log(`\n📊 Summary: Fixed ${fixedCount} out of ${routeFiles.length} files`);
console.log('\n✅ Syntax fixes completed!');