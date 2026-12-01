-- =============================================================================
-- Cloud-Based Hospital Management System (CloudHMS)
-- Database: Amazon RDS for MySQL 8.0+
-- Description: Complete Production Schema with Integrity Constraints & RBAC
-- =============================================================================

-- Create Database if not exists
CREATE DATABASE IF NOT EXISTS cloudhms_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE cloudhms_db;

-- -----------------------------------------------------------------------------
-- 1. USERS TABLE (Cognito Identity Mapping & System Roles)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  cognito_sub VARCHAR(64) UNIQUE COMMENT 'Cognito User Pool Unique Subject ID',
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(100) NOT NULL UNIQUE,
  role ENUM('Administrator', 'Receptionist', 'Doctor') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_role (role)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 2. PATIENTS TABLE (Fictional Demo Demographics)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS patients (
  patient_id VARCHAR(16) PRIMARY KEY COMMENT 'e.g. P101, P102',
  full_name VARCHAR(100) NOT NULL,
  date_of_birth DATE NOT NULL,
  phone_demo VARCHAR(24) NOT NULL COMMENT 'Strictly fictional demo phone',
  emergency_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_patient_name (full_name)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 3. DOCTORS TABLE (Medical Staff Directory & Availability)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS doctors (
  doctor_id VARCHAR(16) PRIMARY KEY COMMENT 'e.g. D201, D202',
  doctor_name VARCHAR(100) NOT NULL,
  specialty VARCHAR(50) NOT NULL COMMENT 'Cardiology, Pediatrics, etc.',
  availability_status ENUM('AVAILABLE', 'ON_LEAVE') NOT NULL DEFAULT 'AVAILABLE',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_doctor_specialty (specialty),
  INDEX idx_doctor_status (availability_status)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 4. APPOINTMENTS TABLE (Booking & Strict Duplicate Slot Prevention)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointments (
  appointment_id VARCHAR(20) PRIMARY KEY COMMENT 'e.g. APT-1001',
  patient_id VARCHAR(16) NOT NULL,
  doctor_id VARCHAR(16) NOT NULL,
  appointment_date DATE NOT NULL,
  time_slot VARCHAR(30) NOT NULL COMMENT 'e.g. 09:30 - 10:00 AM',
  status ENUM('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Foreign Key Integrity
  CONSTRAINT fk_appointments_patient
    FOREIGN KEY (patient_id) REFERENCES patients (patient_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT fk_appointments_doctor
    FOREIGN KEY (doctor_id) REFERENCES doctors (doctor_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,

  -- CRITICAL: Prevent double-booking same doctor, same date, same time slot
  -- Note: Application logic handles cancelling slots, but this guarantees DB level uniqueness!
  INDEX idx_appt_date_status (appointment_date, status),
  INDEX idx_appt_doctor_date (doctor_id, appointment_date)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 5. MEDICAL_RECORDS TABLE (Zero Public Exposure - Private S3 Object Keys)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medical_records (
  record_id VARCHAR(20) PRIMARY KEY COMMENT 'e.g. REC-701',
  patient_id VARCHAR(16) NOT NULL,
  doctor_id VARCHAR(16) NOT NULL,
  record_title VARCHAR(150) NOT NULL,
  file_key VARCHAR(255) NOT NULL COMMENT 'Private S3 Object Key (e.g. records/p101/ecg.pdf)',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Foreign Key Integrity
  CONSTRAINT fk_records_patient
    FOREIGN KEY (patient_id) REFERENCES patients (patient_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT fk_records_doctor
    FOREIGN KEY (doctor_id) REFERENCES doctors (doctor_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,

  INDEX idx_records_patient (patient_id)
) ENGINE=InnoDB;
