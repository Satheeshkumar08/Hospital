-- =============================================================================
-- CloudHMS Sample Seed Data (Strictly Fictional Academic Data)
-- =============================================================================

USE cloudhms_db;

-- 1. Insert System Users (Mapped to Cognito Groups)
INSERT INTO users (username, email, role) VALUES
  ('admin_marcus', 'admin@stjude.demo', 'Administrator'),
  ('reception_sarah', 'reception@stjude.demo', 'Receptionist'),
  ('dr_sarah_connor', 'sconnor@stjude.demo', 'Doctor'),
  ('dr_bruce_banner', 'bbanner@stjude.demo', 'Doctor')
ON DUPLICATE KEY UPDATE email=VALUES(email);

-- 2. Insert Fictional Patients
INSERT INTO patients (patient_id, full_name, date_of_birth, phone_demo, emergency_notes) VALUES
  ('P101', 'Jane Doe (Demo)', '1994-06-15', '+1 555-0145', 'Mild penicillin allergy. Blood group O+'),
  ('P102', 'Alex Vance (Demo)', '1988-03-22', '+1 555-0198', 'Seasonal asthmatic bronchitis.'),
  ('P103', 'Robert Mac (Demo)', '1975-11-04', '+1 555-0172', 'Hypertension under observation.'),
  ('P104', 'Emily Watson (Demo)', '2001-09-18', '+1 555-0121', 'Routine health checkup.')
ON DUPLICATE KEY UPDATE full_name=VALUES(full_name);

-- 3. Insert Doctors Roster
INSERT INTO doctors (doctor_id, doctor_name, specialty, availability_status) VALUES
  ('D201', 'Dr. Sarah Connor, MD', 'Cardiology', 'AVAILABLE'),
  ('D202', 'Dr. Bruce Banner, MD', 'Pediatrics', 'AVAILABLE'),
  ('D203', 'Dr. Clara Oswald, MD', 'General Medicine', 'AVAILABLE'),
  ('D204', 'Dr. Gregory House, MD', 'Neurology', 'ON_LEAVE')
ON DUPLICATE KEY UPDATE availability_status=VALUES(availability_status);

-- 4. Insert Appointments
INSERT INTO appointments (appointment_id, patient_id, doctor_id, appointment_date, time_slot, status) VALUES
  ('APT-1001', 'P101', 'D201', '2026-11-28', '09:30 - 10:00 AM', 'CONFIRMED'),
  ('APT-1002', 'P102', 'D202', '2026-11-28', '10:30 - 11:00 AM', 'PENDING'),
  ('APT-1003', 'P103', 'D203', '2026-11-29', '02:00 - 02:30 PM', 'CONFIRMED')
ON DUPLICATE KEY UPDATE status=VALUES(status);

-- 5. Insert Medical Record References (Zero Public Data - Private S3 Object Keys)
INSERT INTO medical_records (record_id, patient_id, doctor_id, record_title, file_key) VALUES
  ('REC-701', 'P101', 'D201', 'Resting Electrocardiogram (ECG) Report', 'records/p101/2026-11-ecg_resting_scan.pdf'),
  ('REC-702', 'P101', 'D201', 'Lipid Profile & Serum Electrolytes Test', 'records/p101/2026-11-lipid_panel_lab.pdf'),
  ('REC-703', 'P102', 'D202', 'Chest Radiography (X-Ray Digital Scan)', 'records/p102/2026-10-chest_xray_posteroanterior.pdf'),
  ('REC-704', 'P103', 'D203', '24-Hour Ambulatory Blood Pressure Report', 'records/p103/2026-11-ambulatory_bp_trace.pdf')
ON DUPLICATE KEY UPDATE record_title=VALUES(record_title);
