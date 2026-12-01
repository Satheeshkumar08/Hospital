/**
 * Doctor Management Routes
 * Enforces role access: Administrator creates/updates; all roles can view.
 */

const DB = require('../db');
const { requireRoles } = require('../middleware/auth');
const { validateDoctor } = require('../middleware/validator');

function handleDoctorsRoutes(req, res, user, urlPath, method) {
  // 1. GET /api/doctors - List all doctors
  if (method === 'GET' && (urlPath === '/api/doctors' || urlPath === '/api/doctors/')) {
    // All authenticated roles can view doctor roster
    const authError = requireRoles(user, ['Receptionist', 'Doctor', 'Administrator']);
    if (authError) return sendJson(res, authError.status, authError);

    const doctors = DB.all('SELECT * FROM doctors ORDER BY doctor_name ASC');
    return sendJson(res, 200, { count: doctors.length, data: doctors });
  }

  // 2. GET /api/doctors/:id - Get single doctor
  if (method === 'GET' && urlPath.startsWith('/api/doctors/')) {
    const authError = requireRoles(user, ['Receptionist', 'Doctor', 'Administrator']);
    if (authError) return sendJson(res, authError.status, authError);

    const doctorId = urlPath.replace('/api/doctors/', '').trim();
    const doctor = DB.get('SELECT * FROM doctors WHERE doctor_id = ?', [doctorId]);
    if (!doctor) {
      return sendJson(res, 404, { error: `Doctor with ID '${doctorId}' not found.` });
    }
    return sendJson(res, 200, { data: doctor });
  }

  // 3. POST /api/doctors - Add new doctor (ADMINISTRATOR ONLY)
  if (method === 'POST' && (urlPath === '/api/doctors' || urlPath === '/api/doctors/')) {
    const authError = requireRoles(user, ['Administrator']);
    if (authError) return sendJson(res, authError.status, authError);

    const body = req.body;
    const errors = validateDoctor(body);
    if (errors.length > 0) {
      return sendJson(res, 400, { error: 'Validation Failed', details: errors });
    }

    const countRow = DB.get('SELECT COUNT(*) as count FROM doctors');
    const newId = `D20${countRow.count + 1}`;
    const status = body.availability_status || 'AVAILABLE';

    DB.run(
      'INSERT INTO doctors (doctor_id, doctor_name, specialty, availability_status) VALUES (?, ?, ?, ?)',
      [newId, body.doctor_name.trim(), body.specialty, status]
    );

    const createdDoctor = DB.get('SELECT * FROM doctors WHERE doctor_id = ?', [newId]);
    return sendJson(res, 201, {
      message: `Doctor ${body.doctor_name} successfully added to hospital roster with ID ${newId}.`,
      data: createdDoctor
    });
  }

  // 4. PATCH /api/doctors/:id/status - Toggle doctor availability status (ADMINISTRATOR ONLY)
  if (method === 'PATCH' && urlPath.startsWith('/api/doctors/') && urlPath.endsWith('/status')) {
    const authError = requireRoles(user, ['Administrator']);
    if (authError) return sendJson(res, authError.status, authError);

    const parts = urlPath.split('/');
    const doctorId = parts[3]; // /api/doctors/{id}/status

    const doctor = DB.get('SELECT * FROM doctors WHERE doctor_id = ?', [doctorId]);
    if (!doctor) {
      return sendJson(res, 404, { error: `Doctor with ID '${doctorId}' not found.` });
    }

    const newStatus = (req.body && req.body.status) 
      ? req.body.status 
      : (doctor.availability_status === 'AVAILABLE' ? 'ON_LEAVE' : 'AVAILABLE');

    DB.run('UPDATE doctors SET availability_status = ? WHERE doctor_id = ?', [newStatus, doctorId]);

    const updated = DB.get('SELECT * FROM doctors WHERE doctor_id = ?', [doctorId]);
    return sendJson(res, 200, {
      message: `Doctor ${doctor.doctor_name} status updated to ${newStatus}.`,
      data: updated
    });
  }

  return false;
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=UTF-8' });
  res.end(JSON.stringify(payload, null, 2));
  return true;
}

module.exports = handleDoctorsRoutes;
