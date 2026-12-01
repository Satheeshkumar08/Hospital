/**
 * Cloud Hospital Management System (CloudHMS)
 * Database Adapter: Zero-Dependency Local SQLite Engine with MySQL Compatibility
 */

const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const DB_FILE = path.join(__dirname, '..', 'cloudhms_local.db');
const db = new DatabaseSync(DB_FILE);

// Initialize Tables and Constraints locally
function initDatabase() {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      cognito_sub TEXT UNIQUE,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK(role IN ('Administrator', 'Receptionist', 'Doctor')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS patients (
      patient_id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      date_of_birth TEXT NOT NULL,
      phone_demo TEXT NOT NULL,
      emergency_notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS doctors (
      doctor_id TEXT PRIMARY KEY,
      doctor_name TEXT NOT NULL,
      specialty TEXT NOT NULL,
      availability_status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK(availability_status IN ('AVAILABLE', 'ON_LEAVE')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS appointments (
      appointment_id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      doctor_id TEXT NOT NULL,
      appointment_date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (patient_id) REFERENCES patients(patient_id),
      FOREIGN KEY (doctor_id) REFERENCES doctors(doctor_id)
    );

    CREATE TABLE IF NOT EXISTS medical_records (
      record_id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      doctor_id TEXT NOT NULL,
      record_title TEXT NOT NULL,
      file_key TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (patient_id) REFERENCES patients(patient_id),
      FOREIGN KEY (doctor_id) REFERENCES doctors(doctor_id)
    );
  `);

  // Seed default data if database is empty
  seedInitialData();
}

function seedInitialData() {
  const patientCount = db.prepare('SELECT COUNT(*) as count FROM patients').get().count;
  if (patientCount > 0) return; // already seeded

  const insertUser = db.prepare('INSERT OR IGNORE INTO users (username, email, role) VALUES (?, ?, ?)');
  insertUser.run('admin_marcus', 'admin@stjude.demo', 'Administrator');
  insertUser.run('reception_sarah', 'reception@stjude.demo', 'Receptionist');
  insertUser.run('dr_sarah_connor', 'sconnor@stjude.demo', 'Doctor');
  insertUser.run('dr_bruce_banner', 'bbanner@stjude.demo', 'Doctor');

  const insertPatient = db.prepare('INSERT OR IGNORE INTO patients (patient_id, full_name, date_of_birth, phone_demo, emergency_notes) VALUES (?, ?, ?, ?, ?)');
  insertPatient.run('P101', 'Jane Doe (Demo)', '1994-06-15', '+1 555-0145', 'Mild penicillin allergy. Blood group O+');
  insertPatient.run('P102', 'Alex Vance (Demo)', '1988-03-22', '+1 555-0198', 'Seasonal asthmatic bronchitis.');
  insertPatient.run('P103', 'Robert Mac (Demo)', '1975-11-04', '+1 555-0172', 'Hypertension under observation.');
  insertPatient.run('P104', 'Emily Watson (Demo)', '2001-09-18', '+1 555-0121', 'Routine health checkup.');

  const insertDoctor = db.prepare('INSERT OR IGNORE INTO doctors (doctor_id, doctor_name, specialty, availability_status) VALUES (?, ?, ?, ?)');
  insertDoctor.run('D201', 'Dr. Sarah Connor, MD', 'Cardiology', 'AVAILABLE');
  insertDoctor.run('D202', 'Dr. Bruce Banner, MD', 'Pediatrics', 'AVAILABLE');
  insertDoctor.run('D203', 'Dr. Clara Oswald, MD', 'General Medicine', 'AVAILABLE');
  insertDoctor.run('D204', 'Dr. Gregory House, MD', 'Neurology', 'ON_LEAVE');

  const insertAppt = db.prepare('INSERT OR IGNORE INTO appointments (appointment_id, patient_id, doctor_id, appointment_date, time_slot, status) VALUES (?, ?, ?, ?, ?, ?)');
  insertAppt.run('APT-1001', 'P101', 'D201', '2026-11-28', '09:30 - 10:00 AM', 'CONFIRMED');
  insertAppt.run('APT-1002', 'P102', 'D202', '2026-11-28', '10:30 - 11:00 AM', 'PENDING');
  insertAppt.run('APT-1003', 'P103', 'D203', '2026-11-29', '02:00 - 02:30 PM', 'CONFIRMED');

  const insertRecord = db.prepare('INSERT OR IGNORE INTO medical_records (record_id, patient_id, doctor_id, record_title, file_key) VALUES (?, ?, ?, ?, ?)');
  insertRecord.run('REC-701', 'P101', 'D201', 'Resting Electrocardiogram (ECG) Report', 'records/p101/2026-11-ecg_resting_scan.pdf');
  insertRecord.run('REC-702', 'P101', 'D201', 'Lipid Profile & Serum Electrolytes Test', 'records/p101/2026-11-lipid_panel_lab.pdf');
  insertRecord.run('REC-703', 'P102', 'D202', 'Chest Radiography (X-Ray Digital Scan)', 'records/p102/2026-10-chest_xray_posteroanterior.pdf');
  insertRecord.run('REC-704', 'P103', 'D203', '24-Hour Ambulatory Blood Pressure Report', 'records/p103/2026-11-ambulatory_bp_trace.pdf');
}

// Universal query helper
const DB = {
  all(sql, params = []) {
    return db.prepare(sql).all(...params);
  },
  get(sql, params = []) {
    return db.prepare(sql).get(...params);
  },
  run(sql, params = []) {
    return db.prepare(sql).run(...params);
  },
  resetForTesting() {
    db.exec(`
      DELETE FROM appointments;
      DELETE FROM medical_records;
      DELETE FROM patients;
      DELETE FROM doctors;
      DELETE FROM users;
    `);
    seedInitialData();
  }
};

// Auto-initialize schema on import
initDatabase();

module.exports = DB;
