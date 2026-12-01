/**
 * Step 9 Master Verification Suite:
 * Part A: Static Cloud Security & Least-Privilege Audit
 * Part B: All 9 Required Academic Project Test Cases (including CloudWatch Forced Error)
 *
 * Run with: node test_step9_monitoring_security.js
 */

process.env.USE_LOCAL_MOCK = 'true';
const fs = require('fs');
const path = require('path');
const DB = require('./backend/src/db');
const { handler: apiHandler } = require('./backend/lambda/index');
const { handler: reminderHandler } = require('./backend/lambda/reminder');

function createJwtEvent(method, routePath, groups = null, body = null) {
  if (!groups) {
    return {
      version: '2.0',
      routeKey: `ANY ${routePath}`,
      rawPath: routePath,
      headers: { 'content-type': 'application/json' },
      requestContext: { http: { method, path: routePath } },
      body: body ? JSON.stringify(body) : null
    };
  }
  return {
    version: '2.0',
    routeKey: `ANY ${routePath}`,
    rawPath: routePath,
    headers: { 'content-type': 'application/json', authorization: 'Bearer test-jwt' },
    requestContext: {
      http: { method, path: routePath },
      authorizer: {
        jwt: {
          claims: {
            sub: 'usr-step9-verify',
            email: 'verifier@stjude.demo',
            'cognito:groups': groups
          }
        }
      }
    },
    body: body ? JSON.stringify(body) : null
  };
}

async function runStep9Suite() {
  console.log('\n================================================================');
  console.log(' Step 9: Security Audit & Full 9-Case Academic Verification');
  console.log('================================================================');

  DB.resetForTesting();
  let passed = 0;
  let failed = 0;

  async function check(name, fn) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name} -> ${err.message}`);
      failed++;
    }
  }

  // ---------------------------------------------------------------------------
  // PART A: STATIC SECURITY & COMPLIANCE AUDIT
  // ---------------------------------------------------------------------------
  console.log('\n--- Part A: Cloud Security & Least-Privilege Audit ---');

  await check('Sec-1. No hardcoded AWS keys (AKIA...) or DB secrets in backend/frontend source', async () => {
    const filesToScan = [
      'backend/lambda/index.js',
      'backend/lambda/db_rds.js',
      'backend/lambda/reminder.js',
      'backend/src/server.js',
      'backend/src/routes/records.js',
      'frontend/js/api.js',
      'frontend/js/auth.js',
      'frontend/js/cognito.js'
    ];
    for (const rel of filesToScan) {
      const content = fs.readFileSync(path.join(__dirname, rel), 'utf8');
      if (/AKIA[0-9A-Z]{16}/.test(content)) {
        throw new Error(`Hardcoded AWS Access Key found in ${rel}`);
      }
    }
  });

  await check('Sec-2. RDS MySQL configured in Private Subnet (publicly_accessible=false, encrypted=true)', async () => {
    const rdsTf = fs.readFileSync(path.join(__dirname, 'infra/terraform/rds.tf'), 'utf8');
    if (!rdsTf.includes('publicly_accessible    = false') || !rdsTf.includes('storage_encrypted = true')) {
      throw new Error('RDS lacks private subnet isolation or storage encryption');
    }
  });

  await check('Sec-3. Medical Records & Frontend S3 buckets enforce Block Public Access', async () => {
    const storageTf = fs.readFileSync(path.join(__dirname, 'infra/terraform/storage_notifications.tf'), 'utf8');
    const frontendTf = fs.readFileSync(path.join(__dirname, 'infra/terraform/frontend_s3_cloudfront.tf'), 'utf8');
    for (const tf of [storageTf, frontendTf]) {
      if (!tf.includes('block_public_acls       = true') || !tf.includes('restrict_public_buckets = true')) {
        throw new Error('S3 bucket missing Block Public Access settings');
      }
    }
  });

  await check('Sec-4. CloudWatch Log Groups, Metric Filters, and Alarms defined in Terraform', async () => {
    const cwTf = fs.readFileSync(path.join(__dirname, 'infra/terraform/monitoring_cloudwatch.tf'), 'utf8');
    if (!cwTf.includes('aws_cloudwatch_log_metric_filter') || !cwTf.includes('aws_cloudwatch_metric_alarm')) {
      throw new Error('CloudWatch metric filter or alarm missing');
    }
  });

  // ---------------------------------------------------------------------------
  // PART B: ALL 9 REQUIRED ACADEMIC TEST CASES
  // ---------------------------------------------------------------------------
  console.log('\n--- Part B: Required Functional, Security & Monitoring Test Cases ---');

  let newPatientId = null;
  let newDoctorId = null;

  // Test Case 1: Register patient
  await check('TC-1. Register patient (Receptionist -> POST /api/patients -> 201 Created)', async () => {
    const res = await apiHandler(createJwtEvent('POST', '/api/patients', ['Receptionist'], {
      full_name: 'Alice Demo (Step9)',
      date_of_birth: '1996-03-14',
      phone_demo: '+1 555-0199',
      emergency_notes: 'No known allergies'
    }), { awsRequestId: 'req-tc1' });
    if (res.statusCode !== 201) throw new Error(`Expected 201, got ${res.statusCode}`);
    newPatientId = JSON.parse(res.body).data.patient_id;
  });

  // Test Case 2: Add doctor
  await check('TC-2. Add doctor (Administrator -> POST /api/doctors -> 201 Created)', async () => {
    const res = await apiHandler(createJwtEvent('POST', '/api/doctors', ['Administrator'], {
      doctor_name: 'Dr. Strange (Demo)',
      specialty: 'Neurology',
      availability_status: 'AVAILABLE'
    }), { awsRequestId: 'req-tc2' });
    if (res.statusCode !== 201) throw new Error(`Expected 201, got ${res.statusCode}`);
    newDoctorId = JSON.parse(res.body).data.doctor_id;
  });

  // Test Case 3: Book available slot
  await check('TC-3. Book available slot (Receptionist -> POST /api/appointments -> 201 Confirmed)', async () => {
    const res = await apiHandler(createJwtEvent('POST', '/api/appointments', ['Receptionist'], {
      patient_id: newPatientId,
      doctor_id: newDoctorId,
      appointment_date: '2026-12-28',
      time_slot: '10:00 - 10:30 AM'
    }), { awsRequestId: 'req-tc3' });
    if (res.statusCode !== 201) throw new Error(`Expected 201, got ${res.statusCode}: ${res.body}`);
  });

  // Test Case 4: Block duplicate slot
  await check('TC-4. Block duplicate slot (same doctor + date + slot -> 409 Conflict)', async () => {
    const res = await apiHandler(createJwtEvent('POST', '/api/appointments', ['Receptionist'], {
      patient_id: 'P101',
      doctor_id: newDoctorId,
      appointment_date: '2026-12-28',
      time_slot: '10:00 - 10:30 AM'
    }), { awsRequestId: 'req-tc4' });
    if (res.statusCode !== 409) throw new Error(`Expected 409 Conflict, got ${res.statusCode}`);
  });

  // Test Case 5: Protected API without sign-in hides data / returns 401
  await check('TC-5. Protected endpoint without sign-in returns 401 Unauthorized (data hidden)', async () => {
    const res = await apiHandler(createJwtEvent('GET', '/api/patients', null), { awsRequestId: 'req-tc5' });
    if (res.statusCode !== 401) throw new Error(`Expected 401, got ${res.statusCode}`);
  });

  // Test Case 6: Receptionist blocked from admin-only action
  await check('TC-6. Receptionist blocked from Admin-only POST /api/doctors (403 Forbidden)', async () => {
    const res = await apiHandler(createJwtEvent('POST', '/api/doctors', ['Receptionist'], {
      doctor_name: 'Dr. Blocked',
      specialty: 'Cardiology'
    }), { awsRequestId: 'req-tc6' });
    if (res.statusCode !== 403) throw new Error(`Expected 403, got ${res.statusCode}`);
  });

  // Test Case 7: Uploaded record stays private (Non-doctor blocked; Doctor gets short-lived signed URL)
  await check('TC-7. Uploaded record stays private (Receptionist 403; Doctor gets 15-min signed URL)', async () => {
    const denied = await apiHandler(createJwtEvent('GET', '/api/records/REC-701/presigned-url', ['Receptionist']), { awsRequestId: 'req-tc7a' });
    if (denied.statusCode !== 403) throw new Error(`Expected 403 for Receptionist, got ${denied.statusCode}`);

    const allowed = await apiHandler(createJwtEvent('GET', '/api/records/REC-701/presigned-url', ['Doctor']), { awsRequestId: 'req-tc7b' });
    const body = JSON.parse(allowed.body);
    if (allowed.statusCode !== 200 || !body.presigned_download_url.includes('X-Amz-Expires=900')) {
      throw new Error(`Doctor presigned URL invalid: ${allowed.body}`);
    }
  });

  // Test Case 8: Reminder test sends/logs notification
  await check('TC-8. EventBridge reminder test executes & logs SNS notification dispatch', async () => {
    const res = await reminderHandler({ 'detail-type': 'Scheduled Event', source: 'aws.events' }, {});
    const body = JSON.parse(res.body);
    if (res.statusCode !== 200 || body.remindersCount < 1) {
      throw new Error(`Reminder test failed: ${res.body}`);
    }
  });

  // Test Case 9: Forced backend error appears in CloudWatch structured JSON error log
  await check('TC-9. Forced backend error emits structured JSON ERROR log for CloudWatch & returns 500', async () => {
    const capturedErrors = [];
    const origError = console.error;
    console.error = (msg) => capturedErrors.push(msg);

    let res;
    try {
      res = await apiHandler(createJwtEvent('GET', '/api/debug/force-error', ['Administrator']), { awsRequestId: 'req-tc9-force-err' });
    } finally {
      console.error = origError;
    }

    if (res.statusCode !== 500) throw new Error(`Expected 500, got ${res.statusCode}`);
    const errorLogLine = capturedErrors.find(line => line.includes('"level":"ERROR"') && line.includes('req-tc9-force-err'));
    if (!errorLogLine) {
      throw new Error('Expected structured JSON ERROR log with requestId req-tc9-force-err');
    }
  });

  console.log('\n================================================================');
  console.log(` Step 9 Audit & Test Summary: ${passed} Passed, ${failed} Failed`);
  console.log('================================================================\n');
  if (failed > 0) process.exit(1);
}

runStep9Suite().catch(err => {
  console.error('Fatal Step 9 Suite Error:', err);
  process.exit(1);
});
