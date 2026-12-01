/**
 * Cloud Hospital Management System (CloudHMS)
 * Local REST API Server (Node.js Native HTTP)
 * Zero external npm dependencies required!
 */

const http = require('http');
const { authenticateUser } = require('./middleware/auth');
const handlePatientsRoutes = require('./routes/patients');
const handleDoctorsRoutes = require('./routes/doctors');
const handleAppointmentsRoutes = require('./routes/appointments');
const handleRecordsRoutes = require('./routes/records');

const PORT = process.env.PORT || 5000;

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-user-role, x-user-name, x-doctor-id');
}

const server = http.createServer((req, res) => {
  setCorsHeaders(res);

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const reqUrl = new URL(req.url, 'http://127.0.0.1');
  const pathname = reqUrl.pathname;
  const method = req.method;

  // Buffer JSON payload if POST/PATCH/PUT
  let bodyBuffer = '';
  req.on('data', chunk => {
    bodyBuffer += chunk.toString();
  });

  req.on('end', () => {
    let parsedBody = null;
    if (bodyBuffer.trim().length > 0) {
      try {
        parsedBody = JSON.parse(bodyBuffer);
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Malformed JSON payload' }));
        return;
      }
    }
    req.body = parsedBody;

    // Health check endpoint (Public)
    if (method === 'GET' && (pathname === '/api/health' || pathname === '/api/health/')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        status: 'UP',
        service: 'CloudHMS REST API Backend',
        environment: 'Local / AWS Ready',
        timestamp: new Date().toISOString()
      }, null, 2));
      return;
    }

    // Extract authentication context
    const user = authenticateUser(req);

    // Forced error test endpoint (Administrator only - mirrors CloudWatch diagnostic endpoint)
    if (method === 'GET' && (pathname === '/api/debug/force-error' || pathname === '/api/debug/force-error/')) {
      if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Unauthorized: Missing role credentials.' }));
        return;
      }
      if (user.role !== 'Administrator') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `Forbidden: Role '${user.role}' cannot trigger diagnostic error.` }));
        return;
      }
      const errLog = {
        timestamp: new Date().toISOString(),
        level: 'ERROR',
        service: 'cloudhms-local-api',
        action: 'FORCED_DIAGNOSTIC_ERROR',
        role: user.role,
        message: 'Simulated CloudWatch Backend Fault triggered for monitoring verification.'
      };
      console.error(JSON.stringify(errLog));
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal Server Error', message: errLog.message }));
      return;
    }

    // Route dispatch
    let handled = false;

    if (pathname.startsWith('/api/patients')) {
      handled = handlePatientsRoutes(req, res, user, pathname, method);
    } else if (pathname.startsWith('/api/doctors')) {
      handled = handleDoctorsRoutes(req, res, user, pathname, method);
    } else if (pathname.startsWith('/api/appointments')) {
      handled = handleAppointmentsRoutes(req, res, user, pathname, method);
    } else if (pathname.startsWith('/api/records')) {
      handled = handleRecordsRoutes(req, res, user, pathname, method);
    }

    if (!handled) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Not Found',
        message: `Endpoint ${method} ${pathname} does not exist.`
      }, null, 2));
    }
  });
});

if (require.main === module) {
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`====================================================`);
    console.log(` CloudHMS REST API Server running on port ${PORT}!`);
    console.log(` Health check: http://127.0.0.1:${PORT}/api/health`);
    console.log(` Ready for local integration and AWS Lambda migration`);
    console.log(`====================================================`);
  });
}

module.exports = server;
