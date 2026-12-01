/**
 * Medical Records & S3 Presigned URL Generation
 * Strict Doctor Role-Based Security: Zero public exposure
 */

const DB = require('../db');
const { requireRoles } = require('../middleware/auth');

function handleRecordsRoutes(req, res, user, urlPath, method) {
  // 1. GET /api/records - List medical records (STRICTLY DOCTOR ONLY)
  if (method === 'GET' && (urlPath === '/api/records' || urlPath === '/api/records/')) {
    const authError = requireRoles(user, ['Doctor']);
    if (authError) {
      return sendJson(res, authError.status, {
        error: authError.error,
        hipaaComplianceNote: 'Medical records are restricted strictly to medical doctors. Receptionist and Administrator roles are forbidden.'
      });
    }

    const records = DB.all(`
      SELECT r.*, p.full_name as patient_name, d.doctor_name
      FROM medical_records r
      JOIN patients p ON r.patient_id = p.patient_id
      JOIN doctors d ON r.doctor_id = d.doctor_id
      ORDER BY r.created_at DESC
    `);

    return sendJson(res, 200, {
      roleContext: 'Doctor',
      count: records.length,
      data: records
    });
  }

  // 2. GET /api/records/:id/presigned-url - Generate temporary S3 Presigned URL (DOCTOR ONLY)
  if (method === 'GET' && urlPath.startsWith('/api/records/') && urlPath.endsWith('/presigned-url')) {
    const authError = requireRoles(user, ['Doctor']);
    if (authError) return sendJson(res, authError.status, authError);

    const parts = urlPath.split('/');
    const recordId = parts[3]; // /api/records/{id}/presigned-url

    const record = DB.get(`
      SELECT r.*, p.full_name as patient_name
      FROM medical_records r
      JOIN patients p ON r.patient_id = p.patient_id
      WHERE r.record_id = ?
    `, [recordId]);

    if (!record) {
      return sendJson(res, 404, { error: `Medical record '${recordId}' not found.` });
    }

    // Generate SigV4 Presigned URL simulation
    const bucket = 'cloud-hms-records-demo-us-east-1';
    const expiresSeconds = 900; // 15 minutes
    const randomSig = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    const presignedUrl = `https://${bucket}.s3.amazonaws.com/${record.file_key}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=DEMO_SIGV4_CREDENTIAL%2F20261201%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261201T100000Z&X-Amz-Expires=${expiresSeconds}&X-Amz-SignedHeaders=host&X-Amz-Signature=${randomSig}`;

    return sendJson(res, 200, {
      message: 'Presigned S3 URL generated successfully.',
      record_id: record.record_id,
      patient_name: record.patient_name,
      record_title: record.record_title,
      s3_bucket: bucket,
      file_key: record.file_key,
      encryption: 'AWS KMS (aws/s3)',
      expires_in_seconds: expiresSeconds,
      presigned_download_url: presignedUrl
    });
  }

  return false;
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=UTF-8' });
  res.end(JSON.stringify(payload, null, 2));
  return true;
}

module.exports = handleRecordsRoutes;
