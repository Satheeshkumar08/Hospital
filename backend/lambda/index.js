/**
 * Cloud Hospital Management System (CloudHMS)
 * AWS Lambda Main Handler for Amazon API Gateway Integration
 * Architecture: API Gateway -> AWS Lambda -> AWS Secrets Manager -> Amazon RDS MySQL
 */

const { getDbPool } = require('./db_rds');

// Lazy-load AWS SDK v3 clients (included in AWS Lambda Node.js 20.x runtime)
let S3Client = null;
let GetObjectCommand = null;
let PutObjectCommand = null;
let getSignedUrl = null;
let SNSClient = null;
let PublishCommand = null;

try {
  const s3 = require('@aws-sdk/client-s3');
  S3Client = s3.S3Client;
  GetObjectCommand = s3.GetObjectCommand;
  PutObjectCommand = s3.PutObjectCommand;
  getSignedUrl = require('@aws-sdk/s3-request-presigner').getSignedUrl;
} catch {
  // Fallback simulation active when running locally without AWS SDK packages
}

try {
  const sns = require('@aws-sdk/client-sns');
  SNSClient = sns.SNSClient;
  PublishCommand = sns.PublishCommand;
} catch {
  // Fallback simulation active when running locally without AWS SDK packages
}

async function publishAppointmentNotification(appt) {
  const snsTopicArn = process.env.SNS_TOPIC_ARN;
  const region = process.env.AWS_REGION || 'us-east-1';
  const subject = `Appointment Confirmed: ${appt.doctor_name} on ${appt.appointment_date}`;
  const message = `Hello ${appt.patient_name}, your appointment (${appt.appointment_id}) with ${appt.doctor_name} (${appt.specialty}) is confirmed for ${appt.appointment_date} at ${appt.time_slot}.`;

  if (SNSClient && PublishCommand && snsTopicArn && process.env.USE_LOCAL_MOCK !== 'true') {
    const snsClient = new SNSClient({ region });
    const response = await snsClient.send(new PublishCommand({
      TopicArn: snsTopicArn,
      Subject: subject,
      Message: message,
      MessageAttributes: {
        AppointmentId: { DataType: 'String', StringValue: appt.appointment_id },
        PatientId: { DataType: 'String', StringValue: appt.patient_id }
      }
    }));
    return {
      topicArn: snsTopicArn,
      messageId: response.MessageId,
      status: 'PUBLISHED',
      mode: 'AWS_SNS_LIVE'
    };
  }

  console.log(`[SNS SIMULATION] ${subject} | ${message}`);
  return {
    topicArn: snsTopicArn || 'arn:aws:sns:us-east-1:123456789012:cloudhms-appointment-alerts',
    messageId: `sim-${Date.now()}`,
    status: 'PUBLISHED',
    mode: 'SIMULATED'
  };
}

async function generatePresignedUrl(bucket, key, operation = 'GET', expiresSeconds = 900) {
  const region = process.env.AWS_REGION || 'us-east-1';

  if (S3Client && getSignedUrl && process.env.USE_LOCAL_MOCK !== 'true') {
    const s3Client = new S3Client({ region });
    const command = operation === 'PUT'
      ? new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          ContentType: 'application/pdf',
          ServerSideEncryption: 'aws:kms',
          ...(process.env.KMS_KEY_ARN ? { SSEKMSKeyId: process.env.KMS_KEY_ARN } : {})
        })
      : new GetObjectCommand({ Bucket: bucket, Key: key });

    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: expiresSeconds });
    return { url: signedUrl, mode: 'AWS_S3_SIGV4_LIVE' };
  }

  const mockSig = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
  const url = `https://${bucket}.s3.${region}.amazonaws.com/${key}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Date=20261201T100000Z&X-Amz-Expires=${expiresSeconds}&X-Amz-SignedHeaders=host&X-Amz-Signature=${mockSig}`;
  return { url, mode: 'SIMULATED' };
}

// Structured CloudWatch Logger (outputs single-line JSON for CloudWatch Logs Insights)
function logCloudWatch(level, action, meta = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'cloudhms-backend-api',
    action,
    ...meta
  };
  if (level === 'ERROR') {
    console.error(JSON.stringify(entry));
  } else if (level === 'WARN') {
    console.warn(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }
}

// Helper to construct API Gateway Proxy responses
function buildResponse(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-user-role, x-user-name, x-doctor-id',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
    },
    body: JSON.stringify(body, null, 2)
  };
}

// Authentication & Role Extraction (Simulates Cognito Authorizer Claims or uses Live JWT)
function authenticate(event) {
  // Check 1: API Gateway Cryptographically Verified Cognito JWT Claims (Production AWS Mode)
  if (event.requestContext && event.requestContext.authorizer && event.requestContext.authorizer.jwt) {
    const claims = event.requestContext.authorizer.jwt.claims || {};
    let groups = claims['cognito:groups'] || [];
    if (typeof groups === 'string') groups = [groups];

    // Extract role from Cognito groups (Administrator > Receptionist > Doctor)
    let role = 'Receptionist';
    if (groups.includes('Administrator')) role = 'Administrator';
    else if (groups.includes('Doctor')) role = 'Doctor';
    else if (groups.includes('Receptionist')) role = 'Receptionist';
    else if (groups.length > 0) role = groups[0];

    return {
      role,
      username: claims.email || claims.username || claims.sub,
      doctorId: claims['custom:doctor_id'] || 'D201',
      cognitoSub: claims.sub,
      email: claims.email,
      name: claims.name || claims.email
    };
  }

  // Check 2: Direct Headers / Local Simulation Fallback
  const headers = event.headers || {};
  const getHeader = (key) => headers[key] || headers[key.toLowerCase()];

  let role = getHeader('x-user-role');
  const authHeader = getHeader('authorization');

  if (!role && authHeader && authHeader.startsWith('Bearer ')) {
    role = authHeader.substring(7).trim();
  }

  const username = getHeader('x-user-name') || (role ? `${role.toLowerCase()}_user` : null);
  const doctorId = getHeader('x-doctor-id') || 'D201';

  if (!role) return null;

  return { role, username, doctorId };
}

function requireRoles(user, allowedRoles) {
  if (!user) {
    return {
      status: 401,
      error: 'Unauthorized: Missing authentication credentials or role header.'
    };
  }
  if (!allowedRoles.includes(user.role)) {
    return {
      status: 403,
      error: `Forbidden: User with role '${user.role}' lacks permission for this operation.`
    };
  }
  return null;
}

exports.handler = async (event, context) => {
  // Prevent Lambda from waiting for idle open MySQL pool connections
  context.callbackWaitsForEmptyEventLoop = false;

  // Extract HTTP method and path from API Gateway (supports both v1 REST and v2 HTTP API)
  const method = (event.requestContext && event.requestContext.http ? event.requestContext.http.method : event.httpMethod) || 'GET';
  let path = event.rawPath || event.path || '/';

  // Strip stage prefix if present (e.g. /prod/api/health -> /api/health)
  if (path.startsWith('/prod/')) path = path.replace('/prod', '');
  if (path.startsWith('/dev/')) path = path.replace('/dev', '');

  // Handle CORS Preflight OPTIONS
  if (method === 'OPTIONS') {
    return buildResponse(204, {});
  }

  // Parse Body
  let body = {};
  if (event.body) {
    try {
      body = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
    } catch {
      return buildResponse(400, { error: 'Malformed JSON in request body.' });
    }
  }

  // 1. Health Probe Endpoint (Public)
  if (path === '/api/health' || path === '/api/health/') {
    return buildResponse(200, {
      status: 'UP',
      service: 'CloudHMS AWS Lambda Backend',
      runtime: 'AWS Lambda (Node.js 20.x)',
      database: 'Amazon RDS for MySQL (Private Subnet)',
      timestamp: new Date().toISOString()
    });
  }

  // Authenticate user
  const user = authenticate(event);
  const requestId = (context && context.awsRequestId) || `local-${Date.now()}`;

  logCloudWatch('INFO', 'API_REQUEST_RECEIVED', {
    requestId,
    method,
    path,
    role: user ? user.role : 'ANONYMOUS'
  });

  try {
    // Forced Backend Error Endpoint (Administrator only - for CloudWatch Log & Alarm Testing)
    if (path === '/api/debug/force-error' || path === '/api/debug/force-error/') {
      const authErr = requireRoles(user, ['Administrator']);
      if (authErr) {
        logCloudWatch('WARN', 'FORCED_ERROR_AUTH_DENIED', { requestId, role: user ? user.role : 'ANONYMOUS', statusCode: authErr.status });
        return buildResponse(authErr.status, authErr);
      }
      throw new Error('Simulated CloudWatch Backend Fault: Forced diagnostic error triggered by Administrator.');
    }

    const pool = await getDbPool();

    // -------------------------------------------------------------------------
    // 2. PATIENTS MODULE
    // -------------------------------------------------------------------------
    if (path === '/api/patients' || path === '/api/patients/') {
      if (method === 'GET') {
        const authErr = requireRoles(user, ['Receptionist', 'Doctor', 'Administrator']);
        if (authErr) return buildResponse(authErr.status, authErr);

        const [rows] = await pool.query('SELECT * FROM patients ORDER BY created_at DESC');
        return buildResponse(200, { count: rows.length, data: rows });
      }

      if (method === 'POST') {
        const authErr = requireRoles(user, ['Receptionist']);
        if (authErr) return buildResponse(authErr.status, authErr);

        if (!body.full_name || !body.date_of_birth || !body.phone_demo) {
          return buildResponse(400, { error: 'full_name, date_of_birth, and phone_demo are required.' });
        }

        const [[countRow]] = await pool.query('SELECT COUNT(*) as count FROM patients');
        const newId = `P10${countRow.count + 1}`;

        await pool.query(
          'INSERT INTO patients (patient_id, full_name, date_of_birth, phone_demo, emergency_notes) VALUES (?, ?, ?, ?, ?)',
          [newId, body.full_name.trim(), body.date_of_birth, body.phone_demo.trim(), body.emergency_notes || '']
        );

        const [[created]] = await pool.query('SELECT * FROM patients WHERE patient_id = ?', [newId]);
        return buildResponse(201, { message: 'Patient registered successfully.', data: created });
      }
    }

    if (path.startsWith('/api/patients/') && method === 'GET') {
      const authErr = requireRoles(user, ['Receptionist', 'Doctor', 'Administrator']);
      if (authErr) return buildResponse(authErr.status, authErr);

      const patientId = path.replace('/api/patients/', '').trim();
      const [[patient]] = await pool.query('SELECT * FROM patients WHERE patient_id = ?', [patientId]);
      if (!patient) return buildResponse(404, { error: `Patient '${patientId}' not found.` });
      return buildResponse(200, { data: patient });
    }

    // -------------------------------------------------------------------------
    // 3. DOCTORS MODULE
    // -------------------------------------------------------------------------
    if (path === '/api/doctors' || path === '/api/doctors/') {
      if (method === 'GET') {
        const authErr = requireRoles(user, ['Receptionist', 'Doctor', 'Administrator']);
        if (authErr) return buildResponse(authErr.status, authErr);

        const [doctors] = await pool.query('SELECT * FROM doctors ORDER BY doctor_name ASC');
        return buildResponse(200, { count: doctors.length, data: doctors });
      }

      if (method === 'POST') {
        const authErr = requireRoles(user, ['Administrator']);
        if (authErr) return buildResponse(authErr.status, authErr);

        if (!body.doctor_name || !body.specialty) {
          return buildResponse(400, { error: 'doctor_name and specialty are required.' });
        }

        const [[countRow]] = await pool.query('SELECT COUNT(*) as count FROM doctors');
        const newId = `D20${countRow.count + 1}`;
        const status = body.availability_status || 'AVAILABLE';

        await pool.query(
          'INSERT INTO doctors (doctor_id, doctor_name, specialty, availability_status) VALUES (?, ?, ?, ?)',
          [newId, body.doctor_name.trim(), body.specialty, status]
        );

        const [[created]] = await pool.query('SELECT * FROM doctors WHERE doctor_id = ?', [newId]);
        return buildResponse(201, { message: 'Doctor registered successfully.', data: created });
      }
    }

    if (path.startsWith('/api/doctors/') && path.endsWith('/status') && method === 'PATCH') {
      const authErr = requireRoles(user, ['Administrator']);
      if (authErr) return buildResponse(authErr.status, authErr);

      const parts = path.split('/');
      const doctorId = parts[3];

      const [[doctor]] = await pool.query('SELECT * FROM doctors WHERE doctor_id = ?', [doctorId]);
      if (!doctor) return buildResponse(404, { error: `Doctor '${doctorId}' not found.` });

      const newStatus = body.status || (doctor.availability_status === 'AVAILABLE' ? 'ON_LEAVE' : 'AVAILABLE');
      await pool.query('UPDATE doctors SET availability_status = ? WHERE doctor_id = ?', [newStatus, doctorId]);

      const [[updated]] = await pool.query('SELECT * FROM doctors WHERE doctor_id = ?', [doctorId]);
      return buildResponse(200, { message: 'Doctor availability updated.', data: updated });
    }

    // -------------------------------------------------------------------------
    // 4. APPOINTMENTS MODULE (WITH DOUBLE-BOOKING CONFLICT PREVENTION)
    // -------------------------------------------------------------------------
    if (path === '/api/appointments' || path === '/api/appointments/') {
      if (method === 'GET') {
        const authErr = requireRoles(user, ['Receptionist', 'Doctor', 'Administrator']);
        if (authErr) return buildResponse(authErr.status, authErr);

        let query = `
          SELECT a.*, p.full_name as patient_name, d.doctor_name, d.specialty
          FROM appointments a
          JOIN patients p ON a.patient_id = p.patient_id
          JOIN doctors d ON a.doctor_id = d.doctor_id
        `;
        const params = [];

        if (user.role === 'Doctor') {
          query += ' WHERE a.doctor_id = ?';
          params.push(user.doctorId);
        }

        query += ' ORDER BY a.appointment_date ASC, a.time_slot ASC';
        const [appts] = await pool.query(query, params);
        return buildResponse(200, { count: appts.length, data: appts });
      }

      if (method === 'POST') {
        const authErr = requireRoles(user, ['Receptionist']);
        if (authErr) return buildResponse(authErr.status, authErr);

        const { patient_id, doctor_id, appointment_date, time_slot } = body;
        if (!patient_id || !doctor_id || !appointment_date || !time_slot) {
          return buildResponse(400, { error: 'patient_id, doctor_id, appointment_date, and time_slot are required.' });
        }

        // Verify patient
        const [[patient]] = await pool.query('SELECT * FROM patients WHERE patient_id = ?', [patient_id]);
        if (!patient) return buildResponse(404, { error: `Patient '${patient_id}' not found.` });

        // Verify doctor
        const [[doctor]] = await pool.query('SELECT * FROM doctors WHERE doctor_id = ?', [doctor_id]);
        if (!doctor) return buildResponse(404, { error: `Doctor '${doctor_id}' not found.` });
        if (doctor.availability_status !== 'AVAILABLE') {
          return buildResponse(400, { error: `Doctor ${doctor.doctor_name} is currently ON_LEAVE.` });
        }

        // CONFLICT PREVENTION CHECK:
        const [existing] = await pool.query(`
          SELECT * FROM appointments 
          WHERE doctor_id = ? AND appointment_date = ? AND time_slot = ? AND status != 'CANCELLED'
        `, [doctor_id, appointment_date, time_slot]);

        if (existing.length > 0) {
          return buildResponse(409, {
            error: 'Double-Booking Conflict Detected',
            message: `${doctor.doctor_name} is already booked on ${appointment_date} at ${time_slot}.`,
            conflictingAppointmentId: existing[0].appointment_id
          });
        }

        const [[countRow]] = await pool.query('SELECT COUNT(*) as count FROM appointments');
        const newApptId = `APT-${1000 + countRow.count + 1}`;

        await pool.query(`
          INSERT INTO appointments (appointment_id, patient_id, doctor_id, appointment_date, time_slot, status)
          VALUES (?, ?, ?, ?, ?, 'CONFIRMED')
        `, [newApptId, patient_id, doctor_id, appointment_date, time_slot]);

        const [[created]] = await pool.query(`
          SELECT a.*, p.full_name as patient_name, d.doctor_name, d.specialty
          FROM appointments a
          JOIN patients p ON a.patient_id = p.patient_id
          JOIN doctors d ON a.doctor_id = d.doctor_id
          WHERE a.appointment_id = ?
        `, [newApptId]);

        const snsResult = await publishAppointmentNotification(created);

        return buildResponse(201, {
          message: 'Appointment booked successfully.',
          data: created,
          eventWorkflow: snsResult
        });
      }
    }

    if (path.startsWith('/api/appointments/') && path.endsWith('/status') && method === 'PATCH') {
      const authErr = requireRoles(user, ['Receptionist', 'Doctor']);
      if (authErr) return buildResponse(authErr.status, authErr);

      const parts = path.split('/');
      const apptId = parts[3];

      const [[appt]] = await pool.query('SELECT * FROM appointments WHERE appointment_id = ?', [apptId]);
      if (!appt) return buildResponse(404, { error: `Appointment '${apptId}' not found.` });

      const validStatuses = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];
      const newStatus = (body.status || 'CONFIRMED').toUpperCase();
      if (!validStatuses.includes(newStatus)) {
        return buildResponse(400, { error: `Invalid status '${newStatus}'. Allowed: ${validStatuses.join(', ')}.` });
      }

      await pool.query('UPDATE appointments SET status = ? WHERE appointment_id = ?', [newStatus, apptId]);
      const [[updated]] = await pool.query(`
        SELECT a.*, p.full_name as patient_name, d.doctor_name, d.specialty
        FROM appointments a
        JOIN patients p ON a.patient_id = p.patient_id
        JOIN doctors d ON a.doctor_id = d.doctor_id
        WHERE a.appointment_id = ?
      `, [apptId]);

      let eventWorkflow = null;
      if (newStatus === 'CONFIRMED') {
        eventWorkflow = await publishAppointmentNotification(updated);
      }

      return buildResponse(200, {
        message: `Appointment ${apptId} status updated to ${newStatus}.`,
        data: updated,
        ...(eventWorkflow ? { eventWorkflow } : {})
      });
    }

    // -------------------------------------------------------------------------
    // 5. MEDICAL RECORDS MODULE (DOCTOR ONLY - PRIVATE S3 + KMS + PRESIGNED URL)
    // -------------------------------------------------------------------------
    if (path === '/api/records' || path === '/api/records/') {
      const authErr = requireRoles(user, ['Doctor']);
      if (authErr) {
        return buildResponse(authErr.status, {
          error: authErr.error,
          hipaaComplianceNote: 'Medical records are restricted to authenticated Doctors.'
        });
      }

      if (method === 'GET') {
        const [records] = await pool.query(`
          SELECT r.*, p.full_name as patient_name, d.doctor_name
          FROM medical_records r
          JOIN patients p ON r.patient_id = p.patient_id
          JOIN doctors d ON r.doctor_id = d.doctor_id
          ORDER BY r.created_at DESC
        `);
        return buildResponse(200, { count: records.length, data: records });
      }

      if (method === 'POST') {
        const { patient_id, record_title, file_name } = body;
        if (!patient_id || !record_title) {
          return buildResponse(400, { error: 'patient_id and record_title are required.' });
        }

        const [[patient]] = await pool.query('SELECT * FROM patients WHERE patient_id = ?', [patient_id]);
        if (!patient) return buildResponse(404, { error: `Patient '${patient_id}' not found.` });

        const [[countRow]] = await pool.query('SELECT COUNT(*) as count FROM medical_records');
        const newRecId = `REC-${700 + countRow.count + 1}`;
        const safeFileName = (file_name || 'demo_report.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
        const fileKey = `records/${patient_id.toLowerCase()}/${Date.now()}-${safeFileName}`;

        await pool.query(
          'INSERT INTO medical_records (record_id, patient_id, doctor_id, record_title, file_key) VALUES (?, ?, ?, ?, ?)',
          [newRecId, patient_id, user.doctorId || 'D201', record_title.trim(), fileKey]
        );

        const [[created]] = await pool.query('SELECT * FROM medical_records WHERE record_id = ?', [newRecId]);
        const bucket = process.env.DOCS_BUCKET_NAME || 'cloudhms-records-private-demo';
        const uploadSigned = await generatePresignedUrl(bucket, fileKey, 'PUT', 900);

        return buildResponse(201, {
          message: 'Medical record metadata created. Use upload_presigned_url to upload private encrypted document.',
          data: created,
          s3_bucket: bucket,
          upload_presigned_url: uploadSigned.url,
          signing_mode: uploadSigned.mode,
          expires_in_seconds: 900
        });
      }
    }

    if (path.startsWith('/api/records/') && path.endsWith('/presigned-url') && method === 'GET') {
      const authErr = requireRoles(user, ['Doctor']);
      if (authErr) return buildResponse(authErr.status, authErr);

      const parts = path.split('/');
      const recordId = parts[3];

      const [[record]] = await pool.query(`
        SELECT r.*, p.full_name as patient_name
        FROM medical_records r
        JOIN patients p ON r.patient_id = p.patient_id
        WHERE r.record_id = ?
      `, [recordId]);

      if (!record) return buildResponse(404, { error: `Record '${recordId}' not found.` });

      const bucket = process.env.DOCS_BUCKET_NAME || 'cloudhms-records-private-demo';
      const expiresSeconds = 900;
      const signed = await generatePresignedUrl(bucket, record.file_key, 'GET', expiresSeconds);

      return buildResponse(200, {
        message: 'Presigned S3 URL generated successfully.',
        record_id: record.record_id,
        patient_name: record.patient_name,
        record_title: record.record_title,
        s3_bucket: bucket,
        file_key: record.file_key,
        encryption: 'aws:kms',
        signing_mode: signed.mode,
        presigned_download_url: signed.url,
        expires_in_seconds: expiresSeconds
      });
    }

    // Default 404
    return buildResponse(404, { error: 'Not Found', message: `Path ${method} ${path} does not exist.` });

  } catch (error) {
    logCloudWatch('ERROR', 'UNHANDLED_BACKEND_EXCEPTION', {
      requestId,
      method,
      path,
      role: user ? user.role : 'ANONYMOUS',
      statusCode: 500,
      errorMessage: error.message,
      stack: error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : ''
    });
    return buildResponse(500, {
      error: 'Internal Server Error',
      message: error.message,
      requestId
    });
  }
};
