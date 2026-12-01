/**
 * Creates lambda_deployment.zip for AWS Lambda console upload
 * Run with: node backend/lambda/build_zip.js
 */

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const lambdaDir = __dirname;
const zipPath = path.join(lambdaDir, 'lambda_deployment.zip');

console.log('Packaging AWS Lambda function into zip archive...');

if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
}

// Use PowerShell Compress-Archive on Windows
const cmd = `powershell -Command "Compress-Archive -Path '${path.join(lambdaDir, 'index.js')}', '${path.join(lambdaDir, 'db_rds.js')}', '${path.join(lambdaDir, 'reminder.js')}', '${path.join(lambdaDir, 'package.json')}' -DestinationPath '${zipPath}' -Force"`;

try {
  execSync(cmd, { stdio: 'inherit' });
  const stats = fs.statSync(zipPath);
  console.log(`\n✅ Successfully generated: ${zipPath}`);
  console.log(`📦 Size: ${(stats.size / 1024).toFixed(2)} KB`);
  console.log(`🚀 Ready for upload to AWS Lambda Console (Runtime: Node.js 20.x, Handler: index.handler)`);
} catch (err) {
  console.error('Failed to create zip package:', err.message);
  process.exit(1);
}
