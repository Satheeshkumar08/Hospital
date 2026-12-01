/**
 * Step 8 Verification Test Suite:
 * 1. Private S3 Medical Record Presigned URLs (GET & PUT) + RBAC Lock
 * 2. Appointment Confirmation SNS Notification Workflow
 * 3. Amazon EventBridge Scheduled Reminder Worker Execution
 *
 * Run with: node test_step8_s3_sns.js
 */

process.env.USE_LOCAL_MOCK = 'true';
const DB = require('./backend/src/db');
const { handler: apiHandler } = require('./backend/lambda/index');
const { handler: reminderHandler } = require('./backend/lambda/reminder');

function createJwtEvent(method, path, groups = [], body = null) {
  return {
    version: '2.0',
    routeKey: `ANY ${path}`,
    rawPath: path,
    headers: { 'content-type': 'application/json', authorization: 'Bearer test-jwt' },
    requestContext: {
      http: { method, path },
      authorizer: {
        jwt: {
          claims: {
            sub: 'usr-step8-test',
            email: 'tester@stjude.demo',
            'cognito:groups': groups
          }
        }
      }
    },
    body: body ? JSON.stringify(body) : null
  };
}

async function runStep8Tests() {
  console.log('\n================================================================');
  console.log(' Step 8 Test Suite: Private S3 Signed URLs, SNS & EventBridge');
  console.log('================================================================');

  DB.resetForTesting();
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

  // 1. Non-doctor blocked from S3 presigned GET URL
  await test('1. Receptionist blocked from S3 Presigned Download URL (403 Forbidden)', async () => {
    const res = await apiHandler(createJwtEvent('GET', '/api/records/REC-701/presigned-url', ['Receptionist']), {});
    if (res.statusCode !== 403) throw new Error(`Expected 403, got ${res.statusCode}`);
  });

  // 2. Doctor gets S3 presigned GET URL for private KMS-encrypted document
  await test('2. Doctor retrieves 15-min S3 Presigned Download URL for REC-701', async () => {
    const res = await apiHandler(createJwtEvent('GET', '/api/records/REC-701/presigned-url', ['Doctor']), {});
    if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    if (!body.presigned_download_url.includes('X-Amz-Expires=900') || body.encryption !== 'aws:kms') {
      throw new Error(`Invalid presigned payload: ${res.body}`);
    }
  });

  // 3. Doctor creates new medical record metadata & receives S3 upload presigned URL
  await test('3. Doctor registers new medical record & receives S3 PUT Presigned URL', async () => {
    const res = await apiHandler(createJwtEvent('POST', '/api/records', ['Doctor'], {
      patient_id: 'P101',
      record_title: 'Follow-up Echocardiogram (Demo)',
      file_name: 'echo_2026.pdf'
    }), {});
    if (res.statusCode !== 201) throw new Error(`Expected 201, got ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    if (!body.data.file_key.startsWith('records/p101/') || !body.upload_presigned_url) {
      throw new Error(`Missing file_key or upload_presigned_url: ${res.body}`);
    }
  });

  // 4. Booking appointment triggers SNS confirmation event
  await test('4. Booking appointment publishes confirmation notification event (SNS)', async () => {
    const res = await apiHandler(createJwtEvent('POST', '/api/appointments', ['Receptionist'], {
      patient_id: 'P101',
      doctor_id: 'D201',
      appointment_date: '2026-12-18',
      time_slot: '10:30 - 11:00 AM'
    }), {});
    if (res.statusCode !== 201) throw new Error(`Expected 201, got ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    if (!body.eventWorkflow || body.eventWorkflow.status !== 'PUBLISHED') {
      throw new Error(`Expected eventWorkflow PUBLISHED, got ${res.body}`);
    }
  });

  // 5. EventBridge Reminder Worker executes and dispatches reminders for confirmed appointments
  await test('5. EventBridge Reminder Worker processes confirmed appointments & logs SNS notifications', async () => {
    const scheduledEvent = {
      version: '0',
      id: 'evt-daily-reminder-test',
      'detail-type': 'Scheduled Event',
      source: 'aws.events'
    };
    const res = await reminderHandler(scheduledEvent, {});
    if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    if (!body.remindersCount || body.remindersCount < 1 || !Array.isArray(body.dispatched)) {
      throw new Error(`Expected dispatched reminders, got ${res.body}`);
    }
  });

  console.log('================================================================');
  console.log(` Step 8 Test Summary: ${passed} Passed, ${failed} Failed`);
  console.log('================================================================\n');
  if (failed > 0) process.exit(1);
}

runStep8Tests().catch(err => {
  console.error('Fatal Step 8 Test Error:', err);
  process.exit(1);
});
