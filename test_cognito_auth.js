/**
 * Amazon Cognito & API Gateway JWT Authorizer Test Suite
 * Validates role-based claims verification in AWS Lambda
 * Run with: node test_cognito_auth.js
 */

process.env.USE_LOCAL_MOCK = 'true';
const { handler } = require('./backend/lambda/index');

// Helper to construct synthetic API Gateway event with JWT Authorizer context
function createJwtEvent(method, path, claims, body = null) {
  return {
    version: '2.0',
    routeKey: `ANY ${path}`,
    rawPath: path,
    headers: {
      'content-type': 'application/json',
      'authorization': 'Bearer mock-jwt-token-signature-verified'
    },
    requestContext: {
      http: {
        method,
        path
      },
      // Injected by Amazon API Gateway JWT Authorizer after verifying Cognito signature:
      authorizer: {
        jwt: {
          claims: {
            sub: claims.sub || 'usr-uuid-1234',
            email: claims.email || 'user@stjude.demo',
            name: claims.name || 'Demo User',
            'cognito:groups': claims.groups || [],
            iss: 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_example',
            exp: Math.floor(Date.now() / 1000) + 3600
          }
        }
      }
    },
    body: body ? JSON.stringify(body) : null
  };
}

async function runCognitoAuthTests() {
  console.log('\n================================================================');
  console.log(' Amazon Cognito User Pool & JWT Authorizer Test Suite');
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

  // 1. Receptionist JWT Claims
  await step('1. Receptionist JWT: Registers patient via verified "Receptionist" group claim', async () => {
    const event = createJwtEvent('POST', '/api/patients', {
      sub: 'usr-rec-001',
      email: 'reception@stjude.demo',
      name: 'Sarah Jenkins',
      groups: ['Receptionist']
    }, {
      full_name: 'Cognito Verified Patient',
      date_of_birth: '1993-07-15',
      phone_demo: '+1 555-0888',
      emergency_notes: 'Cognito JWT authorization test'
    });

    const res = await handler(event, {});
    if (res.statusCode !== 201) throw new Error(`Expected 201, got ${res.statusCode}: ${res.body}`);
  });

  // 2. Receptionist JWT blocked from Admin operation
  await step('2. Receptionist JWT: Blocked with 403 Forbidden when calling Admin-only /api/doctors', async () => {
    const event = createJwtEvent('POST', '/api/doctors', {
      sub: 'usr-rec-001',
      email: 'reception@stjude.demo',
      groups: ['Receptionist']
    }, {
      doctor_name: 'Dr. Unauthorized',
      specialty: 'Cardiology'
    });

    const res = await handler(event, {});
    if (res.statusCode !== 403) throw new Error(`Expected 403, got ${res.statusCode}`);
  });

  // 3. Administrator JWT allows Admin operation
  await step('3. Administrator JWT: Permitted to register new Doctor on roster', async () => {
    const event = createJwtEvent('POST', '/api/doctors', {
      sub: 'usr-adm-001',
      email: 'admin@stjude.demo',
      name: 'Marcus Wright',
      groups: ['Administrator']
    }, {
      doctor_name: 'Dr. Beverly Crusher, MD',
      specialty: 'General Medicine',
      availability_status: 'AVAILABLE'
    });

    const res = await handler(event, {});
    if (res.statusCode !== 201) throw new Error(`Expected 201, got ${res.statusCode}: ${res.body}`);
  });

  // 4. Receptionist JWT blocked from Doctor Medical Records
  await step('4. Receptionist JWT: Blocked with 403 from inspecting HIPAA S3 records', async () => {
    const event = createJwtEvent('GET', '/api/records', {
      sub: 'usr-rec-001',
      email: 'reception@stjude.demo',
      groups: ['Receptionist']
    });

    const res = await handler(event, {});
    if (res.statusCode !== 403) throw new Error(`Expected 403, got ${res.statusCode}`);
  });

  // 5. Doctor JWT permitted to inspect Medical Records
  await step('5. Doctor JWT: Successfully retrieves private S3 records with "Doctor" group claim', async () => {
    const event = createJwtEvent('GET', '/api/records', {
      sub: 'usr-doc-001',
      email: 'sconnor@stjude.demo',
      name: 'Dr. Sarah Connor, MD',
      groups: ['Doctor']
    });

    const res = await handler(event, {});
    if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
  });

  console.log('================================================================');
  console.log(` Cognito Auth Test Summary: ${passed} Passed, ${failed} Failed`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
}

runCognitoAuthTests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
