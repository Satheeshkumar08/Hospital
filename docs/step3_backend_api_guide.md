# Step 3: MySQL Schema & Local Backend REST APIs

## 1. Overview
In Step 3, we implemented the relational database model and the backend REST API engine for the **Cloud-Based Hospital Management System**.

The database architecture is designed for **Amazon RDS for MySQL 8.0+** (with full DDL scripts provided). For local development and testing, the backend incorporates a zero-dependency local database engine (built-in SQLite) with the exact same relational constraints—meaning you do not need to install or configure a local MySQL server to test every endpoint.

---

## 2. Directory Structure
```
backend/
├── database/
│   ├── schema.sql          # Production DDL for Amazon RDS MySQL (Tables, Keys, Constraints)
│   └── seed_data.sql       # Initial seed data for system testing
├── src/
│   ├── db.js               # Universal DB layer with auto-initialization & query helper
│   ├── middleware/
│   │   ├── auth.js         # Role extraction & RBAC permission enforcement (Cognito simulation)
│   │   └── validator.js    # Strict input validation with descriptive error messages
│   ├── routes/
│   │   ├── patients.js     # Patient registration & lookup
│   │   ├── doctors.js      # Doctor directory & admin roster management
│   │   ├── appointments.js # Booking engine with Double-Booking Conflict Prevention
│   │   └── records.js      # Doctor-restricted records & S3 Presigned URL generator
│   └── server.js           # Native Node.js REST API server (CORS-enabled, port 5000)
├── test_api.js             # Automated CLI test suite validating 11 test scenarios
└── cloudhms_local.db       # Local SQLite database file (created automatically)
```

---

## 3. Database Schema Specification (Amazon RDS MySQL)

Refer to [schema.sql](file:///d:/SATHISH/host/backend/database/schema.sql) and [seed_data.sql](file:///d:/SATHISH/host/backend/database/seed_data.sql):

### 1. `users` Table
Maps Amazon Cognito User Pool identities to application roles.
- `user_id` (INT PK AUTO_INCREMENT)
- `cognito_sub` (VARCHAR(64) UNIQUE)
- `username` (VARCHAR(50) UNIQUE)
- `email` (VARCHAR(100) UNIQUE)
- `role` (ENUM: `'Administrator'`, `'Receptionist'`, `'Doctor'`)
- `created_at` (TIMESTAMP)

### 2. `patients` Table
Stores fictional patient demographic and emergency profile data.
- `patient_id` (VARCHAR(16) PK) — e.g., `P101`, `P102`
- `full_name` (VARCHAR(100) NOT NULL)
- `date_of_birth` (DATE NOT NULL)
- `phone_demo` (VARCHAR(24) NOT NULL)
- `emergency_notes` (TEXT)
- `created_at` (TIMESTAMP)

### 3. `doctors` Table
Maintains medical staff credentials and active duty statuses.
- `doctor_id` (VARCHAR(16) PK) — e.g., `D201`
- `doctor_name` (VARCHAR(100) NOT NULL)
- `specialty` (VARCHAR(50) NOT NULL) — Cardiology, Pediatrics, etc.
- `availability_status` (ENUM: `'AVAILABLE'`, `'ON_LEAVE'`)
- `created_at` (TIMESTAMP)

### 4. `appointments` Table
Records consultations with relational foreign keys and double-booking protection.
- `appointment_id` (VARCHAR(20) PK) — e.g., `APT-1001`
- `patient_id` (VARCHAR(16) FK $\rightarrow$ `patients.patient_id`)
- `doctor_id` (VARCHAR(16) FK $\rightarrow$ `doctors.doctor_id`)
- `appointment_date` (DATE NOT NULL)
- `time_slot` (VARCHAR(30) NOT NULL) — e.g., `09:30 - 10:00 AM`
- `status` (ENUM: `'PENDING'`, `'CONFIRMED'`, `'COMPLETED'`, `'CANCELLED'`)
- `created_at` (TIMESTAMP)

### 5. `medical_records` Table
Stores metadata and **private S3 object keys** (no public URLs).
- `record_id` (VARCHAR(20) PK) — e.g., `REC-701`
- `patient_id` (VARCHAR(16) FK $\rightarrow$ `patients.patient_id`)
- `doctor_id` (VARCHAR(16) FK $\rightarrow$ `doctors.doctor_id`)
- `record_title` (VARCHAR(150) NOT NULL)
- `file_key` (VARCHAR(255) NOT NULL) — e.g., `records/p101/2026-11-ecg_resting_scan.pdf`
- `created_at` (TIMESTAMP)

---

## 4. REST API Endpoint Catalog

| Method | Endpoint | Allowed Roles | Description | Expected Status |
| :--- | :--- | :--- | :--- | :---: |
| `GET` | `/api/health` | Public | Health check / uptime probe | `200 OK` |
| `GET` | `/api/patients` | Receptionist, Doctor, Admin | List all registered patients | `200 OK` |
| `GET` | `/api/patients/:id` | Receptionist, Doctor, Admin | Fetch single patient profile | `200 OK` / `404` |
| `POST` | `/api/patients` | **Receptionist** | Register new patient (validates payload) | `201 Created` / `400` |
| `GET` | `/api/doctors` | All Authenticated | List all doctors on roster | `200 OK` |
| `POST` | `/api/doctors` | **Administrator** | Add doctor to hospital roster | `201 Created` / `403` |
| `PATCH` | `/api/doctors/:id/status`| **Administrator** | Toggle availability (`AVAILABLE` $\leftrightarrow$ `ON_LEAVE`) | `200 OK` / `403` |
| `GET` | `/api/appointments` | All Authenticated | Doctor sees assigned only; others see all | `200 OK` |
| `POST` | `/api/appointments` | **Receptionist** | Book slot with **Double-Booking Detection** | `201` / `409 Conflict` |
| `PATCH` | `/api/appointments/:id/status`| Receptionist, Doctor | Change status to `CONFIRMED` / `CANCELLED` | `200 OK` |
| `GET` | `/api/records` | **Doctor Only** | List records (Blocks Receptionist & Admin) | `200 OK` / `403 Forbidden`|
| `GET` | `/api/records/:id/presigned-url`| **Doctor Only** | Generate 15-minute expiring S3 SigV4 URL | `200 OK` / `403 Forbidden`|

---

## 5. Security & Double-Booking Logic

### 1. Role Enforcement (Cognito Simulation)
Each incoming request is inspected for an `x-user-role` header (or `Authorization: Bearer <Role>`). If missing $\rightarrow$ `401 Unauthorized`. If the active role is not in the endpoint's permitted whitelist $\rightarrow$ `403 Forbidden`.

### 2. Double-Booking Conflict Prevention
When `POST /api/appointments` is invoked:
1. Validates that the requested doctor exists and is marked `AVAILABLE`.
2. Executes query:
   ```sql
   SELECT * FROM appointments 
   WHERE doctor_id = ? 
     AND appointment_date = ? 
     AND time_slot = ? 
     AND status != 'CANCELLED';
   ```
3. If an existing appointment is found:
   Returns **`HTTP 409 Conflict`**:
   ```json
   {
     "error": "Double-Booking Conflict Detected",
     "message": "Dr. Sarah Connor, MD is already booked on 2026-12-05 at 11:00 - 11:30 AM. Please select an alternative slot.",
     "conflictingAppointmentId": "APT-1004"
   }
   ```
4. If the slot is free:
   Inserts the new booking and generates an asynchronous **Amazon SNS event notification** payload.

---

## 6. How to Run & Verify

### 1. Run the Automated Test Suite (11 Test Cases)
Run the test runner from the root workspace:
```powershell
node backend/test_api.js
```
Expected output:
```
===========================================================
 CloudHMS REST API Test Suite: Verification & Security RBAC
===========================================================
  ✅ [PASS] 1. Health check returns 200 UP
  ✅ [PASS] 2. Protected endpoint without sign-in/role returns 401 Unauthorized
  ✅ [PASS] 3. Receptionist blocked from Admin-only action (POST /doctors) with 403
  ✅ [PASS] 4. Register patient as Receptionist returns 201 Created
  ✅ [PASS] 5. Add doctor as Administrator returns 201 Created
  ✅ [PASS] 6. Book available slot returns 201 Created and SNS notification event
  ✅ [PASS] 7. Block duplicate slot returns 409 Conflict
  ✅ [PASS] 8. Medical records protected: Receptionist receives 403 Forbidden
  ✅ [PASS] 9. Medical records accessible to Doctor returns 200 OK
  ✅ [PASS] 10. Doctor requests S3 Presigned URL returns 200 with temporary link
  ✅ [PASS] 11. Missing required fields in patient registration returns 400 Bad Request
===========================================================
 Results: 11 Passed, 0 Failed
===========================================================
```

### 2. Start the REST API Server Manually
To start the server for interactive curl / Postman calls:
```powershell
node backend/src/server.js
```
The server listens on **`http://127.0.0.1:5000`**.
