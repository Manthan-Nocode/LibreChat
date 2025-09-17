const fs = require('fs');
const path = require('path');

// Directory containing university routes
const routesDir = path.join(__dirname, '..', 'api', 'routes', 'university');

// Get all JavaScript files in the directory
const routeFiles = fs.readdirSync(routesDir).filter(file => file.endsWith('.js'));

console.log('Updating university routes to use new role validation...\n');

let updatedCount = 0;

routeFiles.forEach(file => {
  const filePath = path.join(routesDir, file);
  let content = fs.readFileSync(filePath, 'utf8');
  
  const originalContent = content;
  
  // Replace requireUniversityJwtAuth with validateUserRole + requireAdmin
  content = content.replace(
    /requireUniversityJwtAuth/g,
    'validateUserRole, requireAdmin'
  );
  
  // Replace checkRoleOrHigher with requireRole
  content = content.replace(
    /checkRoleOrHigher\(\[(['"])(.+?)\1\]\)/g,
    'requireRole([$2])'
  );
  
  // Write back if changed
  if (content !== originalContent) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`✅ Updated ${file}`);
    updatedCount++;
  } else {
    console.log(`ℹ️  No changes needed for ${file}`);
  }
});

console.log(`\n📊 Summary: Updated ${updatedCount} out of ${routeFiles.length} files`);

// Now update the main server.js to add role validation middleware
const serverPath = path.join(__dirname, '..', 'api', 'server', 'index.js');
let serverContent = fs.readFileSync(serverPath, 'utf8');

// Add role validation middleware after authentication
if (serverContent.includes("app.use('/api', authenticateRequest);") && 
    !serverContent.includes("validateUserRole")) {
  
  serverContent = serverContent.replace(
    "app.use('/api', authenticateRequest);",
    "app.use('/api', authenticateRequest);\n\n// Role validation middleware\napp.use('/api', validateUserRole);"
  );
  
  fs.writeFileSync(serverPath, serverContent, 'utf8');
  console.log('✅ Updated server.js to include role validation middleware');
} else {
  console.log('ℹ️  Server.js already has role validation or structure is different');
}

console.log('\n✅ Route updates completed!');