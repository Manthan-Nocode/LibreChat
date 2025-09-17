const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Find all files that use requireUniversityJwtAuth
console.log('🔍 Finding files that use requireUniversityJwtAuth...');

try {
  const result = execSync('grep -r "requireUniversityJwtAuth" api/routes/university/', { encoding: 'utf8' });
  const files = result.split('\n').filter(line => line.trim()).map(line => line.split(':')[0]);
  const uniqueFiles = [...new Set(files)];
  
  console.log('📁 Files to update:');
  uniqueFiles.forEach(file => console.log(`  - ${file}`));
  
  // Update each file
  uniqueFiles.forEach(filePath => {
    console.log(`\n🔄 Updating ${filePath}...`);
    
    const fullPath = path.join(process.cwd(), filePath);
    let content = fs.readFileSync(fullPath, 'utf8');
    
    // Replace import statements
    content = content.replace(
      /const requireUniversityJwtAuth = require\(['"`][^'"`]*requireUniversityJwtAuth['"`]\);?/g,
      'const { authenticateRequest, requireUniversityAdmin } = require(\'../../server/middleware\');'
    );
    
    // Replace usage in routes
    content = content.replace(
      /requireUniversityJwtAuth,\s*/g,
      'authenticateRequest, '
    );
    
    content = content.replace(
      /requireUniversityJwtAuth/g,
      'authenticateRequest'
    );
    
    fs.writeFileSync(fullPath, content);
    console.log(`✅ Updated ${filePath}`);
  });
  
  console.log('\n✅ All files updated successfully!');
  
} catch (error) {
  if (error.status === 1) {
    console.log('✅ No files found with requireUniversityJwtAuth');
  } else {
    console.error('❌ Error:', error.message);
  }
}