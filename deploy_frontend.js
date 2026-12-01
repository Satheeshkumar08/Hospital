/**
 * CloudHMS Frontend S3 Uploader & CloudFront Cache Invalidator
 * Usage:
 *   node deploy_frontend.js <BUCKET_NAME> [CLOUDFRONT_DIST_ID]
 * Example:
 *   node deploy_frontend.js cloudhms-frontend-demo-a1b2 E1ABC2XYZ3
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const bucketName = process.argv[2] || process.env.FRONTEND_BUCKET_NAME;
const distId = process.argv[3] || process.env.CLOUDFRONT_DIST_ID;

if (!bucketName) {
  console.log('================================================================');
  console.log(' CloudHMS Frontend S3 & CloudFront Deployment Helper');
  console.log('================================================================');
  console.log(' Usage: node deploy_frontend.js <BUCKET_NAME> [CLOUDFRONT_DISTRIBUTION_ID]');
  console.log(' Example: node deploy_frontend.js cloudhms-frontend-demo-1234 E12345EXAMPLE');
  console.log('================================================================');
  process.exit(1);
}

const frontendDir = path.join(__dirname, 'frontend');

const MIME_MAP = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function getFiles(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getFiles(fullPath));
    } else {
      if (!file.endsWith('serve.js')) {
        results.push(fullPath);
      }
    }
  });
  return results;
}

console.log('================================================================');
console.log(` Deploying CloudHMS Frontend to Amazon S3: s3://${bucketName}`);
console.log('================================================================');

const files = getFiles(frontendDir);
let uploaded = 0;

for (const filePath of files) {
  const relativePath = path.relative(frontendDir, filePath).replace(/\\/g, '/');
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_MAP[ext] || 'application/octet-stream';

  console.log(` -> Uploading ${relativePath} (${contentType})...`);

  const s3Uri = `s3://${bucketName}/${relativePath}`;
  const cmd = `aws s3 cp "${filePath}" "${s3Uri}" --content-type "${contentType}" --cache-control "public, max-age=300"`;

  try {
    execSync(cmd, { stdio: 'pipe' });
    uploaded++;
  } catch (err) {
    console.error(`Failed to upload ${relativePath}:`, err.message);
  }
}

console.log(`\n✅ Upload complete: ${uploaded} files synced to s3://${bucketName}`);

if (distId) {
  console.log(`\nInvalidating CloudFront distribution cache: ${distId}...`);
  try {
    const invalidationCmd = `aws cloudfront create-invalidation --distribution-id ${distId} --paths "/*"`;
    execSync(invalidationCmd, { stdio: 'inherit' });
    console.log('✅ CloudFront cache invalidation initiated (path: /*)!');
  } catch (err) {
    console.warn('Could not invalidate CloudFront cache automatically:', err.message);
  }
}

console.log('================================================================\n');
