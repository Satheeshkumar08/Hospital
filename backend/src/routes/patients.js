/**
 * Patient Management Routes
 * Enforces role access: Receptionists create; Receptionists, Doctors, Admins view.
 */

const DB = require('../db');
const { requireRoles } = require('../middleware/auth');
const { validatePatient } = require('../middleware/validator');

function handlePatientsRoutes(req, res, user, urlPath, method) {
  // 1. GET /api/patients - List all patients
  if (method === 'GET' && (urlPath === '/api/patients' || urlPath === '/api/patients/')) {
    const authError = requireRoles(user, ['Receptionist', 'Doctor', 'Administrator']);
    if (authError) return sendJson(res, authError.status, authError);

    const patients = DB.all('SELECT * FROM patients ORDER BY created_at DESC');
    return sendJson(res, 200, { count: patients.length, data: patients });
  }

  // 2. GET /api/patients/:id - Get single patient by ID
  if (method === 'GET' && urlPath.startsWith('/api/patients/')) {
    const authError = requireRoles(user, ['Receptionist', 'Doctor', 'Administrator']);
    if (authError) return sendJson(res, authError.status, authError);

    const patientId = urlPath.replace('/api/patients/', '').trim();
    const patient = DB.get('SELECT * FROM patients WHERE patient_id = ?', [patientId]);
    if (!patient) {
      return sendJson(res, 404, { error: `Patient with ID '${patientId}' not found.` });
    }
    return sendJson(res, 200, { data: patient });
  }

  // 3. POST /api/patients - Register new patient (Receptionist Only)
  if (method === 'POST' && (urlPath === '/api/patients' || urlPath === '/api/patients/')) {
    const authError = requireRoles(user, ['Receptionist']);
    if (authError) return sendJson(res, authError.status, authError);

    const body = req.body;
    const errors = validatePatient(body);
    if (errors.length > 0) {
      return sendJson(res, 400, { error: 'Validation Failed', details: errors });
    }

    // Generate auto-incremented ID
    const countRow = DB.get('SELECT COUNT(*) as count FROM patients');
    const newId = `P10${countRow.count + 1}`;

    DB.run(
      'INSERT INTO patients (patient_id, full_name, date_of_birth, phone_demo, emergency_notes) VALUES (?, ?, ?, ?, ?)',
      [newId, body.full_name.trim(), body.date_of_birth, body.phone_demo.trim(), body.emergency_notes || '']
    );

    const createdPatient = DB.get('SELECT * FROM patients WHERE patient_id = ?', [newId]);
    return sendJson(res, 201, {
      message: `Patient registered successfully with ID ${newId}.`,
      data: createdPatient
    });
  }

  return false;
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=UTF-8' });
  res.end(JSON.stringify(payload, null, 2));
  return true;
}

module.exports = handlePatientsRoutes;
