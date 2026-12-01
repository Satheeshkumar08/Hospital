/**
 * Cloud Hospital Management System (CloudHMS)
 * Unified Local Development & Demonstration Launcher
 * Starts Backend REST API (port 5000) and Frontend Web Server (port 3000)
 * Run with: node run_local.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

// 1. Import and start Backend REST API Server
const backendServer = require('./backend/src/server');
const BACKEND_PORT = 5000;

// 2. Setup Frontend Static Server
const FRONTEND_PORT = 3000;
const FRONTEND_DIR = path.join(__dirname, 'frontend');

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const frontendServer = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/' || reqPath === '') {
    reqPath = '/index.html';
  }

  const filePath = path.join(FRONTEND_DIR, reqPath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
        res.end('404 Not Found');
      } else {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=UTF-8' });
        res.end(`500 Server Error: ${err.code}`);
      }
    } else {
      res.writeHead(200, { 
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(content);
    }
  });
});

// Start both servers
backendServer.listen(BACKEND_PORT, '127.0.0.1', () => {
  frontendServer.listen(FRONTEND_PORT, '127.0.0.1', () => {
    console.log('\n================================================================');
    console.log(' 🏥  Cloud-Based Hospital Management System (Academic Demo)    ');
    console.log('================================================================');
    console.log(` 🚀 Frontend Web UI:      http://localhost:${FRONTEND_PORT}`);
    console.log(` ⚙️  Backend REST API:     http://localhost:${BACKEND_PORT}/api`);
    console.log(` 🔍 API Health Probe:     http://localhost:${BACKEND_PORT}/api/health`);
    console.log('----------------------------------------------------------------');
    console.log(' Demo Accounts & Roles:');
    console.log('   - Receptionist:  Sarah Jenkins   (Register patients, book slots)');
    console.log('   - Doctor:        Dr. S. Connor   (Inspect private S3 records)');
    console.log('   - Administrator: Marcus Wright   (Manage physician roster)');
    console.log('----------------------------------------------------------------');
    console.log(' Press Ctrl+C in this terminal to shut down both servers cleanly.');
    console.log('================================================================\n');
  });
});
