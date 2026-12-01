/**
 * Appointment Scheduling & Duplicate Booking Prevention Engine
 * Enforces role access: Receptionist books; Doctor/Receptionist update status.
 */

const DB = require('../db');
const { requireRoles } = require('../middleware/auth');
const { validateAppointment } = require('../middleware/validator');

function handleAppointmentsRoutes(req, res, user, urlPath, method) {
  // 1. GET /api/appointments - List appointments (Filtered by role)
  if (method === 'GET' && (urlPath === '/api/appointments' || urlPath === '/api/appointments/')) {
    const authError = requireRoles(user, ['Receptionist', 'Doctor', 'Administrator']);
    if (authError) return sendJson(res, authError.status, authError);

    let appointments;
    if (user.role === 'Doctor') {
      // Doctor role: restrict view to appointments assigned to them
      appointments = DB.all(`
        SELECT a.*, p.full_name as patient_name, d.doctor_name, d.specialty
        FROM appointments a
        JOIN patients p ON a.patient_id = p.patient_id
        JOIN doctors d ON a.doctor_id = d.doctor_id
        WHERE a.doctor_id = ?
        ORDER BY a.appointment_date ASC, a.time_slot ASC
      `, [user.doctorId]);
    } else {
      // Receptionist & Administrator: view all appointments
      appointments = DB.all(`
        SELECT a.*, p.full_name as patient_name, d.doctor_name, d.specialty
        FROM appointments a
        JOIN patients p ON a.patient_id = p.patient_id
        JOIN doctors d ON a.doctor_id = d.doctor_id
        ORDER BY a.appointment_date ASC, a.time_slot ASC
      `);
    }

    return sendJson(res, 200, {
      roleContext: user.role,
      count: appointments.length,
      data: appointments
    });
  }

  // 2. POST /api/appointments - Book new appointment with DOUBLE-BOOKING CONFLICT PREVENTION
  if (method === 'POST' && (urlPath === '/api/appointments' || urlPath === '/api/appointments/')) {
    const authError = requireRoles(user, ['Receptionist']);
    if (authError) return sendJson(res, authError.status, authError);

    const body = req.body;
    const errors = validateAppointment(body);
    if (errors.length > 0) {
      return sendJson(res, 400, { error: 'Validation Failed', details: errors });
    }

    // A. Verify patient exists
    const patient = DB.get('SELECT * FROM patients WHERE patient_id = ?', [body.patient_id]);
    if (!patient) {
      return sendJson(res, 404, { error: `Patient '${body.patient_id}' not found.` });
    }

    // B. Verify doctor exists and is available
    const doctor = DB.get('SELECT * FROM doctors WHERE doctor_id = ?', [body.doctor_id]);
    if (!doctor) {
      return sendJson(res, 404, { error: `Doctor '${body.doctor_id}' not found.` });
    }
    if (doctor.availability_status !== 'AVAILABLE') {
      return sendJson(res, 400, {
        error: `Doctor ${doctor.doctor_name} is currently ON_LEAVE and not accepting bookings.`
      });
    }

    // C. CRITICAL CONFLICT CHECK: Prevent double-booking
    // Check if the doctor already has an active (non-cancelled) booking on the same date and slot
    const existingBooking = DB.get(`
      SELECT a.*, p.full_name as patient_name
      FROM appointments a
      JOIN patients p ON a.patient_id = p.patient_id
      WHERE a.doctor_id = ? AND a.appointment_date = ? AND a.time_slot = ? AND a.status != 'CANCELLED'
    `, [body.doctor_id, body.appointment_date, body.time_slot]);

    if (existingBooking) {
      // Return HTTP 409 Conflict!
      return sendJson(res, 409, {
        error: 'Double-Booking Conflict Detected',
        message: `${doctor.doctor_name} is already booked on ${body.appointment_date} at ${body.time_slot}. Please select an alternative slot.`,
        conflictingAppointmentId: existingBooking.appointment_id
      });
    }

    // D. Insert confirmed appointment
    const countRow = DB.get('SELECT COUNT(*) as count FROM appointments');
    const newApptId = `APT-${1000 + countRow.count + 1}`;

    DB.run(`
      INSERT INTO appointments (appointment_id, patient_id, doctor_id, appointment_date, time_slot, status)
      VALUES (?, ?, ?, ?, ?, 'CONFIRMED')
    `, [newApptId, body.patient_id, body.doctor_id, body.appointment_date, body.time_slot]);

    const created = DB.get(`
      SELECT a.*, p.full_name as patient_name, p.phone_demo, d.doctor_name, d.specialty
      FROM appointments a
      JOIN patients p ON a.patient_id = p.patient_id
      JOIN doctors d ON a.doctor_id = d.doctor_id
      WHERE a.appointment_id = ?
    `, [newApptId]);

    // E. Event-Driven Workflow Simulation (Amazon SNS / EventBridge payload)
    const snsEvent = {
      eventSource: 'aws.sns.hospital-appointments',
      topicArn: 'arn:aws:sns:us-east-1:123456789012:hospital-appointment-confirmation',
      messageId: `msg-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      status: 'PUBLISHED',
      payload: {
        appointment_id: newApptId,
        recipient_phone: patient.phone_demo,
        patient_name: patient.full_name,
        doctor_name: doctor.doctor_name,
        date: body.appointment_date,
        slot: body.time_slot,
        message: `Your appointment with ${doctor.doctor_name} is confirmed for ${body.appointment_date} at ${body.time_slot}.`
      }
    };

    return sendJson(res, 201, {
      message: 'Appointment booked successfully.',
      data: created,
      eventWorkflow: snsEvent
    });
  }

  // 3. PATCH /api/appointments/:id/status - Update appointment status (Doctor or Receptionist)
  if (method === 'PATCH' && urlPath.startsWith('/api/appointments/') && urlPath.endsWith('/status')) {
    const authError = requireRoles(user, ['Receptionist', 'Doctor']);
    if (authError) return sendJson(res, authError.status, authError);

    const parts = urlPath.split('/');
    const apptId = parts[3]; // /api/appointments/{id}/status

    const appt = DB.get('SELECT * FROM appointments WHERE appointment_id = ?', [apptId]);
    if (!appt) {
      return sendJson(res, 404, { error: `Appointment '${apptId}' not found.` });
    }

    const validStatuses = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];
    const newStatus = req.body && req.body.status ? req.body.status.toUpperCase() : 'CONFIRMED';
    if (!validStatuses.includes(newStatus)) {
      return sendJson(res, 400, {
        error: `Invalid status '${newStatus}'. Allowed: [${validStatuses.join(', ')}].`
      });
    }

    DB.run('UPDATE appointments SET status = ? WHERE appointment_id = ?', [newStatus, apptId]);
    const updated = DB.get('SELECT * FROM appointments WHERE appointment_id = ?', [apptId]);

    return sendJson(res, 200, {
      message: `Appointment ${apptId} status updated to ${newStatus}.`,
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

module.exports = handleAppointmentsRoutes;
