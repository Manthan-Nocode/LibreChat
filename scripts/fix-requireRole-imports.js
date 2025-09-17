const fs = require('fs');
const path = require('path');

// Directory containing university routes
const routesDir = path.join(__dirname, '..', 'api', 'routes', 'university');

// Get all JavaScript files in the directory
const routeFiles = fs.readdirSync(routesDir).filter(file => file.endsWith('.js'));

console.log('Adding requireRole imports to all university routes...\n');

let fixedCount = 0;

routeFiles.forEach(file => {
  const filePath = path.join(routesDir, file);
  let content = fs.readFileSync(filePath, 'utf8');
  
  const originalContent = content;
  
  // Check if file uses requireRole but doesn't import it
  if (content.includes('requireRole') && content.includes('require(\'../../server/middleware\')')) {
    // Add requireRole to the import if it's missing
    content = content.replace(
      /const \{ authenticateRequest([^}]*) \} = require\('\.\.\/\.\.\/server\/middleware'\);/,
      (match, p1) => {
        if (p1.includes('requireRole')) {
          return match; // Already has requireRole
        }
        return `const { authenticateRequest${p1}, requireRole } = require('../../server/middleware');`;
      }
    );
  }
  
  // Write back if changed
  if (content !== originalContent) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`✅ Fixed imports in ${file}`);
    fixedCount++;
  }
});

console.log(`\n📊 Summary: Fixed imports in ${fixedCount} out of ${routeFiles.length} files`);
console.log('\n✅ Import fixes completed!');