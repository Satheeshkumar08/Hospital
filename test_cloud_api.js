/**
 * Cloud Deployment Test Runner for Amazon API Gateway & AWS Lambda
 * Usage: node test_cloud_api.js <API_GATEWAY_URL>
 * Example: node test_cloud_api.js https://abc123xyz.execute-api.us-east-1.amazonaws.com
 */

const https = require('https');
const http = require('http');

let baseUrl = process.argv[2] || process.env.API_URL || 'http://127.0.0.1:5000';
if (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1);

function request(endpoint, options = {}, data = null) {
  const fullUrl = new URL(`${baseUrl}${endpoint}`);
  const client = fullUrl.protocol === 'https:' ? https : http;

  return new Promise((resolve, reject) => {
    const reqOptions = {
      protocol: fullUrl.protocol,
      hostname: fullUrl.hostname,
      port: fullUrl.port || (fullUrl.protocol === 'https:' ? 443 : 80),
      path: fullUrl.pathname + fullUrl.search,
      method: options.method || 'GET',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    };

    const req = client.request(reqOptions, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch {
          resolve({ status: res.statusCode, raw: body });
        }
      });
    });

    req.on('error', reject);
    if (data) req.write(JSON.stringify(data));
    req.end();
  });
}

async function runCloudVerification() {
  console.log('\n================================================================');
  console.log(' CloudHMS Cloud API Test: Amazon API Gateway & AWS Lambda');
  console.log(` Target Endpoint: ${baseUrl}`);
  console.log('================================================================');

  let passed = 0;
  let failed = 0;

  async function step(name, fn) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name} -> ${err.message}`);
      failed++;
    }
  }

  // 1. Health Probe
  await step('1. API Gateway -> Lambda health check returns 200 UP', async () => {
    const res = await request('/api/health');
    if (res.status !== 200 || res.data.status !== 'UP') {
      throw new Error(`Expected 200 UP, received ${res.status}: ${JSON.stringify(res.data)}`);
    }
  });

  // 2. Unauthenticated check
  await step('2. Protected route without role header returns 401 Unauthorized', async () => {
    const res = await request('/api/patients');
    if (res.status !== 401) {
      throw new Error(`Expected 401, got ${res.status}`);
    }
  });

  // 3. Receptionist registers patient
  await step('3. Receptionist registers patient via Lambda + RDS MySQL', async () => {
    const res = await request('/api/patients', {
      method: 'POST',
      headers: { 'x-user-role': 'Receptionist' }
    }, {
      full_name: 'Cloud Demo Patient',
      date_of_birth: '1990-05-20',
      phone_demo: '+1 555-0777',
      emergency_notes: 'AWS Lambda RDS test'
    });
    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}`);
  });

  // 4. Double-Booking Conflict Check
  await step('4. Double-booking slot detects collision and returns 409 Conflict', async () => {
    // Attempt booking 1
    await request('/api/appointments', {
      method: 'POST',
      headers: { 'x-user-role': 'Receptionist' }
    }, {
      patient_id: 'P101',
      doctor_id: 'D201',
      appointment_date: '2026-12-20',
      time_slot: '09:00 - 09:30 AM'
    });

    // Attempt booking 2 (Duplicate!)
    const res = await request('/api/appointments', {
      method: 'POST',
      headers: { 'x-user-role': 'Receptionist' }
    }, {
      patient_id: 'P102',
      doctor_id: 'D201',
      appointment_date: '2026-12-20',
      time_slot: '09:00 - 09:30 AM'
    });

    if (res.status !== 409) {
      throw new Error(`Expected 409 Conflict, received status ${res.status}`);
    }
  });

  // 5. Medical Records Guard (RBAC)
  await step('5. Medical records endpoint forbids Receptionist with 403', async () => {
    const res = await request('/api/records', {
      headers: { 'x-user-role': 'Receptionist' }
    });
    if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
  });

  console.log('================================================================');
  console.log(` Cloud Test Results: ${passed} Passed, ${failed} Failed`);
  console.log('================================================================\n');
}

runCloudVerification().catch(err => {
  console.error('Fatal Error:', err);
  process.exit(1);
});
