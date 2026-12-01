/**
 * Automated Test Runner for CloudHMS Backend REST APIs
 * Verifies all 10 core test cases including RBAC security & conflict prevention
 */

const http = require('http');
const server = require('./src/server');
const DB = require('./src/db');

const TEST_PORT = 5001;

function makeRequest(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, data: json });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', reject);

    if (postData) {
      req.write(JSON.stringify(postData));
    }
    req.end();
  });
}

async function runAllTests() {
  console.log('===========================================================');
  console.log(' CloudHMS REST API Test Suite: Verification & Security RBAC');
  console.log('===========================================================');

  // Reset database state for clean test run
  DB.resetForTesting();

  await new Promise((resolve) => server.listen(TEST_PORT, '127.0.0.1', resolve));

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}: ${err.message}`);
      failed++;
    }
  }

  try {
    // Test 1: Health check
    await test('1. Health check returns 200 UP', async () => {
      const res = await makeRequest({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/health',
        method: 'GET'
      });
      if (res.status !== 200 || res.data.status !== 'UP') {
        throw new Error(`Expected 200 UP, got ${res.status}`);
      }
    });

    // Test 2: Unauthenticated request rejected
    await test('2. Protected endpoint without sign-in/role returns 401 Unauthorized', async () => {
      const res = await makeRequest({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/patients',
        method: 'GET'
      });
      if (res.status !== 401) {
        throw new Error(`Expected 401 Unauthorized, got ${res.status}`);
      }
    });

    // Test 3: Receptionist blocked from Admin-only action
    await test('3. Receptionist blocked from Admin-only action (POST /doctors) with 403', async () => {
      const res = await makeRequest({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/doctors',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'Receptionist'
        }
      }, {
        doctor_name: 'Dr. Test Unauthorized',
        specialty: 'Cardiology'
      });
      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden, got ${res.status}`);
      }
    });

    // Test 4: Register patient as Receptionist
    await test('4. Register patient as Receptionist returns 201 Created', async () => {
      const res = await makeRequest({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/patients',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'Receptionist'
        }
      }, {
        full_name: 'Test Patient (Demo)',
        date_of_birth: '1995-08-12',
        phone_demo: '+1 555-0999',
        emergency_notes: 'Demo test profile'
      });
      if (res.status !== 201 || !res.data.data.patient_id) {
        throw new Error(`Expected 201 with patient_id, got ${res.status}`);
      }
    });

    // Test 5: Add doctor as Administrator
    await test('5. Add doctor as Administrator returns 201 Created', async () => {
      const res = await makeRequest({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/doctors',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'Administrator'
        }
      }, {
        doctor_name: 'Dr. John Watson, MD',
        specialty: 'General Medicine',
        availability_status: 'AVAILABLE'
      });
      if (res.status !== 201 || !res.data.data.doctor_id) {
        throw new Error(`Expected 201 with doctor_id, got ${res.status}`);
      }
    });

    // Test 6: Book available appointment slot
    await test('6. Book available slot returns 201 Created and SNS notification event', async () => {
      const res = await makeRequest({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/appointments',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'Receptionist'
        }
      }, {
        patient_id: 'P101',
        doctor_id: 'D201',
        appointment_date: '2026-12-05',
        time_slot: '11:00 - 11:30 AM'
      });
      if (res.status !== 201 || !res.data.eventWorkflow) {
        throw new Error(`Expected 201 with eventWorkflow, got ${res.status}`);
      }
    });

    // Test 7: Block duplicate slot (Double-booking conflict)
    await test('7. Block duplicate slot returns 409 Conflict', async () => {
      const res = await makeRequest({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/appointments',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'Receptionist'
        }
      }, {
        patient_id: 'P102', // different patient!
        doctor_id: 'D201',  // same doctor!
        appointment_date: '2026-12-05', // same date!
        time_slot: '11:00 - 11:30 AM'   // same slot!
      });
      if (res.status !== 409) {
        throw new Error(`Expected 409 Conflict, got ${res.status}`);
      }
    });

    // Test 8: Medical records protected from Receptionist
    await test('8. Medical records protected: Receptionist receives 403 Forbidden', async () => {
      const res = await makeRequest({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/records',
        method: 'GET',
        headers: {
          'x-user-role': 'Receptionist'
        }
      });
      if (res.status !== 403) {
        throw new Error(`Expected 403 Forbidden, got ${res.status}`);
      }
    });

    // Test 9: Medical records accessible to Doctor
    await test('9. Medical records accessible to Doctor returns 200 OK', async () => {
      const res = await makeRequest({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/records',
        method: 'GET',
        headers: {
          'x-user-role': 'Doctor',
          'x-doctor-id': 'D201'
        }
      });
      if (res.status !== 200 || !Array.isArray(res.data.data)) {
        throw new Error(`Expected 200 with records array, got ${res.status}`);
      }
    });

    // Test 10: Generate S3 Presigned URL as Doctor
    await test('10. Doctor requests S3 Presigned URL returns 200 with temporary link', async () => {
      const res = await makeRequest({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/records/REC-701/presigned-url',
        method: 'GET',
        headers: {
          'x-user-role': 'Doctor'
        }
      });
      if (res.status !== 200 || !res.data.presigned_download_url) {
        throw new Error(`Expected 200 with presigned_download_url, got ${res.status}`);
      }
    });

    // Test 11: Input validation check
    await test('11. Missing required fields in patient registration returns 400 Bad Request', async () => {
      const res = await makeRequest({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/patients',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'Receptionist'
        }
      }, {
        full_name: '' // empty!
      });
      if (res.status !== 400 || !res.data.details) {
        throw new Error(`Expected 400 with validation details, got ${res.status}`);
      }
    });

  } finally {
    server.close();
    console.log('===========================================================');
    console.log(` Results: ${passed} Passed, ${failed} Failed`);
    console.log('===========================================================');
    if (failed > 0) process.exit(1);
  }
}

runAllTests().catch(err => {
  console.error('Test Suite encountered fatal error:', err);
  process.exit(1);
});
