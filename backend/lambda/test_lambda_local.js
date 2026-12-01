/**
 * AWS Lambda Local Simulation Tester
 * Simulates incoming Amazon API Gateway v2 HTTP Proxy Events directly into index.handler
 * Run with: node backend/lambda/test_lambda_local.js
 */

process.env.USE_LOCAL_MOCK = 'true';
const { handler } = require('./index');

function createApiGatewayEvent(method, path, headers = {}, body = null) {
  return {
    version: '2.0',
    routeKey: `ANY ${path}`,
    rawPath: path,
    rawQueryString: '',
    headers: {
      'content-type': 'application/json',
      ...headers
    },
    requestContext: {
      http: {
        method,
        path,
        protocol: 'HTTP/1.1',
        sourceIp: '127.0.0.1',
        userAgent: 'APIGateway-Simulation-Tester'
      }
    },
    body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : null,
    isBase64Encoded: false
  };
}

async function runLambdaLocalTests() {
  console.log('================================================================');
  console.log(' AWS Lambda Handler Local Invocation Test (API Gateway Event)');
  console.log('================================================================');

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name} -> ${err.message}`);
      failed++;
    }
  }

  // 1. Health check event
  await test('1. Event { GET /api/health } returns HTTP 200 with UP status', async () => {
    const event = createApiGatewayEvent('GET', '/api/health');
    const res = await handler(event, {});
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}`);
    const body = JSON.parse(res.body);
    if (body.status !== 'UP') throw new Error(`Status not UP: ${JSON.stringify(body)}`);
  });

  // 2. Unauthorized request
  await test('2. Event { GET /api/patients } without role header returns HTTP 401', async () => {
    const event = createApiGatewayEvent('GET', '/api/patients');
    const res = await handler(event, {});
    if (res.statusCode !== 401) throw new Error(`Expected 401, got ${res.statusCode}`);
  });

  // 3. Register patient as Receptionist
  let createdPatientId = null;
  await test('3. Event { POST /api/patients } as Receptionist returns HTTP 201 Created', async () => {
    const event = createApiGatewayEvent('POST', '/api/patients', {
      'x-user-role': 'Receptionist'
    }, {
      full_name: 'Lambda Test Patient',
      date_of_birth: '1992-04-10',
      phone_demo: '+1 555-0333',
      emergency_notes: 'Serverless Lambda Test'
    });
    const res = await handler(event, {});
    if (res.statusCode !== 201) throw new Error(`Status ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    createdPatientId = body.data.patient_id;
  });

  // 4. Double booking conflict check
  await test('4. Event { POST /api/appointments } with duplicate slot returns HTTP 409 Conflict', async () => {
    // Book slot 1
    const event1 = createApiGatewayEvent('POST', '/api/appointments', {
      'x-user-role': 'Receptionist'
    }, {
      patient_id: createdPatientId,
      doctor_id: 'D201',
      appointment_date: '2026-12-25',
      time_slot: '10:00 - 10:30 AM'
    });
    const res1 = await handler(event1, {});
    if (res1.statusCode !== 201) throw new Error(`Booking 1 failed: ${res1.body}`);

    // Book slot 2 (Duplicate!)
    const event2 = createApiGatewayEvent('POST', '/api/appointments', {
      'x-user-role': 'Receptionist'
    }, {
      patient_id: 'P101',
      doctor_id: 'D201',
      appointment_date: '2026-12-25',
      time_slot: '10:00 - 10:30 AM'
    });
    const res2 = await handler(event2, {});
    if (res2.statusCode !== 409) throw new Error(`Expected 409, got ${res2.statusCode}: ${res2.body}`);
  });

  // 5. Medical Records Guard (Receptionist forbidden)
  await test('5. Event { GET /api/records } as Receptionist returns HTTP 403 Forbidden', async () => {
    const event = createApiGatewayEvent('GET', '/api/records', {
      'x-user-role': 'Receptionist'
    });
    const res = await handler(event, {});
    if (res.statusCode !== 403) throw new Error(`Expected 403, got ${res.statusCode}`);
  });

  // 6. Medical Records Access (Doctor permitted)
  await test('6. Event { GET /api/records } as Doctor returns HTTP 200 with records list', async () => {
    const event = createApiGatewayEvent('GET', '/api/records', {
      'x-user-role': 'Doctor'
    });
    const res = await handler(event, {});
    if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
    const body = JSON.parse(res.body);
    if (!Array.isArray(body.data)) throw new Error('data is not an array');
  });

  console.log('================================================================');
  console.log(` Lambda Test Results: ${passed} Passed, ${failed} Failed`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
}

runLambdaLocalTests().catch(err => {
  console.error('Fatal Lambda Test Error:', err);
  process.exit(1);
});
