/**
 * Request Validation Middleware
 * Enforces strict input validation and descriptive error messaging
 */

function validatePatient(body) {
  const errors = [];
  if (!body) return ['Request body is required.'];

  if (!body.full_name || typeof body.full_name !== 'string' || body.full_name.trim().length < 2) {
    errors.push('full_name is required (minimum 2 characters).');
  }

  if (!body.date_of_birth || !/^\d{4}-\d{2}-\d{2}$/.test(body.date_of_birth)) {
    errors.push('date_of_birth is required in YYYY-MM-DD format.');
  }

  if (!body.phone_demo || typeof body.phone_demo !== 'string' || body.phone_demo.trim().length < 5) {
    errors.push('phone_demo is required.');
  }

  return errors;
}

function validateDoctor(body) {
  const errors = [];
  if (!body) return ['Request body is required.'];

  if (!body.doctor_name || typeof body.doctor_name !== 'string' || body.doctor_name.trim().length < 2) {
    errors.push('doctor_name is required (minimum 2 characters).');
  }

  const validSpecialties = ['Cardiology', 'Pediatrics', 'General Medicine', 'Orthopedics', 'Neurology', 'Dermatology'];
  if (!body.specialty || !validSpecialties.includes(body.specialty)) {
    errors.push(`specialty must be one of: ${validSpecialties.join(', ')}.`);
  }

  if (body.availability_status && !['AVAILABLE', 'ON_LEAVE'].includes(body.availability_status)) {
    errors.push("availability_status must be either 'AVAILABLE' or 'ON_LEAVE'.");
  }

  return errors;
}

function validateAppointment(body) {
  const errors = [];
  if (!body) return ['Request body is required.'];

  if (!body.patient_id || typeof body.patient_id !== 'string') {
    errors.push('patient_id is required.');
  }

  if (!body.doctor_id || typeof body.doctor_id !== 'string') {
    errors.push('doctor_id is required.');
  }

  if (!body.appointment_date || !/^\d{4}-\d{2}-\d{2}$/.test(body.appointment_date)) {
    errors.push('appointment_date is required in YYYY-MM-DD format.');
  }

  if (!body.time_slot || typeof body.time_slot !== 'string') {
    errors.push('time_slot is required (e.g. 09:30 - 10:00 AM).');
  }

  return errors;
}

module.exports = {
  validatePatient,
  validateDoctor,
  validateAppointment
};
