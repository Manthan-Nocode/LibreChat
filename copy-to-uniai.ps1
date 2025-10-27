# Copy Essential Files to UNIAI
# Run this to copy your keys and configs

Write-Host "🔄 Copying essential files for UNIAI..." -ForegroundColor Cyan

$sourceRoot = "C:\Users\manth\Downloads\University AI\LibreChat"
$files = @(
    ".env",
    "librechat.yaml",
    "uniai-rag-key.json"
)

# Check if files exist and copy
foreach ($file in $files) {
    $source = Join-Path $sourceRoot $file
    if (Test-Path $source) {
        Copy-Item $source -Destination "." -Force
        Write-Host "✅ Copied: $file" -ForegroundColor Green
    } else {
        Write-Host "⚠️  Not found: $file (you'll need to create this)" -ForegroundColor Yellow
    }
}

# Copy database backup if exists
$backupSource = Join-Path $sourceRoot "database-backups"
if (Test-Path $backupSource) {
    Write-Host "`n📦 Copying database backups..." -ForegroundColor Cyan
    Copy-Item $backupSource -Destination "." -Recurse -Force
    Write-Host "✅ Copied database-backups folder" -ForegroundColor Green
} else {
    Write-Host "ℹ️  No database-backups folder found (create backup first)" -ForegroundColor Blue
}

Write-Host "`n🎉 Done! Your UNIAI setup is complete!" -ForegroundColor Green
Write-Host "`nNext steps:" -ForegroundColor Cyan
Write-Host "1. npm install" -ForegroundColor White
Write-Host "2. cd client && npm install" -ForegroundColor White
Write-Host "3. npm run backend:dev (terminal 1)" -ForegroundColor White
Write-Host "4. npm run frontend:dev (terminal 2)" -ForegroundColor White
