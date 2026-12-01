/**
 * End-to-End Integration Test Suite for CloudHMS
 * Validates the Complete Multi-Module Academic Workflow
 */

const http = require('http');
const server = require('./backend/src/server');
const DB = require('./backend/src/db');

const TEST_PORT = 5002;

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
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

async function runE2ETests() {
  console.log('\n================================================================');
  console.log(' CloudHMS End-to-End Integration Test: Step 4 Academic Demo');
  console.log('================================================================');

  DB.resetForTesting();
  await new Promise(resolve => server.listen(TEST_PORT, '127.0.0.1', resolve));

  let pass = 0;
  let fail = 0;

  async function step(description, fn) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${description}`);
      pass++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${description} -> ${err.message}`);
      fail++;
    }
  }

  try {
    let registeredPatientId = null;
    let addedDoctorId = null;
    let bookedApptId = null;

    // Step 1: System Health
    await step('1. REST API backend responds to Health Check with status UP', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/health',
        method: 'GET'
      });
      if (res.status !== 200 || res.data.status !== 'UP') throw new Error(`Status ${res.status}`);
    });

    // Step 2: Patient Registration (Receptionist)
    await step('2. Receptionist registers patient "John Wick (Demo)" with validation', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/patients',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-role': 'Receptionist' }
      }, {
        full_name: 'John Wick (Demo)',
        date_of_birth: '1974-09-02',
        phone_demo: '+1 555-0811',
        emergency_notes: 'Allergic to sulfonamides'
      });
      if (res.status !== 201 || !res.data.data.patient_id) throw new Error(`Status ${res.status}`);
      registeredPatientId = res.data.data.patient_id;
    });

    // Step 3: Verify Patient in Directory
    await step('3. Fetch patient list and verify registered patient exists in SQLite/MySQL', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/patients/${registeredPatientId}`,
        method: 'GET',
        headers: { 'x-user-role': 'Receptionist' }
      });
      if (res.status !== 200 || res.data.data.full_name !== 'John Wick (Demo)') {
        throw new Error(`Expected John Wick, got ${JSON.stringify(res.data)}`);
      }
    });

    // Step 4: Add Doctor (Administrator)
    await step('4. Administrator adds "Dr. Leonard McCoy, MD" (Orthopedics) to roster', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/doctors',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-role': 'Administrator' }
      }, {
        doctor_name: 'Dr. Leonard McCoy, MD',
        specialty: 'Orthopedics',
        availability_status: 'AVAILABLE'
      });
      if (res.status !== 201 || !res.data.data.doctor_id) throw new Error(`Status ${res.status}`);
      addedDoctorId = res.data.data.doctor_id;
    });

    // Step 5: Enforce RBAC - Receptionist cannot add Doctor
    await step('5. Enforce RBAC: Receptionist attempting to add Doctor receives 403 Forbidden', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/doctors',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-role': 'Receptionist' }
      }, {
        doctor_name: 'Dr. Hacker Fake',
        specialty: 'Cardiology'
      });
      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    // Step 6: Toggle Doctor Availability (Admin)
    await step('6. Administrator toggles doctor status to ON_LEAVE and then AVAILABLE', async () => {
      // Toggle to ON_LEAVE
      const res1 = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/doctors/${addedDoctorId}/status`,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-user-role': 'Administrator' }
      }, { status: 'ON_LEAVE' });
      if (res1.status !== 200 || res1.data.data.availability_status !== 'ON_LEAVE') throw new Error('Toggle failed');

      // Toggle back to AVAILABLE
      const res2 = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/doctors/${addedDoctorId}/status`,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-user-role': 'Administrator' }
      }, { status: 'AVAILABLE' });
      if (res2.status !== 200 || res2.data.data.availability_status !== 'AVAILABLE') throw new Error('Toggle back failed');
    });

    // Step 7: Book Appointment (Receptionist)
    await step('7. Receptionist books appointment for registered patient with new doctor', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/appointments',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-role': 'Receptionist' }
      }, {
        patient_id: registeredPatientId,
        doctor_id: addedDoctorId,
        appointment_date: '2026-12-10',
        time_slot: '10:00 - 10:30 AM'
      });
      if (res.status !== 201 || !res.data.data.appointment_id) throw new Error(`Status ${res.status}`);
      bookedApptId = res.data.data.appointment_id;
    });

    // Step 8: Double-Booking Conflict Engine Check
    await step('8. Conflict Engine: Second booking for exact same doctor, date & slot blocked with 409', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/appointments',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-role': 'Receptionist' }
      }, {
        patient_id: 'P101', // Different patient!
        doctor_id: addedDoctorId, // Same doctor!
        appointment_date: '2026-12-10', // Same date!
        time_slot: '10:00 - 10:30 AM' // Same time slot!
      });
      if (res.status !== 409 || !res.data.error.includes('Double-Booking Conflict')) {
        throw new Error(`Expected 409 Conflict, got ${res.status}`);
      }
    });

    // Step 9: Doctor-Filtered Appointment View
    await step('9. Doctor role view restricts appointments to only assigned consultations', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/appointments',
        method: 'GET',
        headers: { 'x-user-role': 'Doctor', 'x-doctor-id': addedDoctorId }
      });
      if (res.status !== 200 || !Array.isArray(res.data.data)) throw new Error('Fetch failed');
      const allBelong = res.data.data.every(a => a.doctor_id === addedDoctorId);
      if (!allBelong) throw new Error('Doctor view contains appointments belonging to other doctors!');
    });

    // Step 10: Medical Records RBAC Guard (Receptionist Forbidden)
    await step('10. Medical Records Guard: Receptionist receives 403 Forbidden with HIPAA note', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/records',
        method: 'GET',
        headers: { 'x-user-role': 'Receptionist' }
      });
      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    });

    // Step 11: Medical Records S3 Presigned URL (Doctor Permitted)
    await step('11. Doctor generates temporary 15-minute Amazon S3 Presigned URL for demo record', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/records/REC-701/presigned-url',
        method: 'GET',
        headers: { 'x-user-role': 'Doctor' }
      });
      if (res.status !== 200 || !res.data.presigned_download_url.includes('X-Amz-Signature')) {
        throw new Error(`Presigned URL generation failed: ${JSON.stringify(res.data)}`);
      }
    });

  } finally {
    server.close();
    console.log('================================================================');
    console.log(` End-to-End Test Summary: ${pass} Steps Passed, ${fail} Failed`);
    console.log('================================================================\n');
    if (fail > 0) process.exit(1);
  }
}

runE2ETests().catch(err => {
  console.error('E2E Test Execution Error:', err);
  process.exit(1);
});
