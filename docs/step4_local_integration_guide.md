# Step 4: Local Multi-Module End-to-End Integration

## 1. Overview
In Step 4, we connected the **Frontend Single-Page Application (SPA)** with the **Backend REST API Server** to create a fully integrated, working local hospital management prototype. 

The frontend now sends real asynchronous HTTP requests to the backend with automated Amazon Cognito role headers (`x-user-role`, `Authorization: Bearer <Role>`), and dynamically reflects live database updates, conflict errors, and security restrictions.

---

## 2. Integration Architecture

```
+-----------------------------------------------------------------------------------------+
|                                    WEB BROWSER                                          |
|                                                                                         |
|   [ Frontend SPA: index.html ]                                                          |
|         │                                                                               |
|         ├── User changes role in UI  ──► Auth (auth.js) stores role in localStorage     |
|         │                                                                               |
|         └── User clicks Action       ──► Api Client (api.js) dispatches fetch()         |
|                                              │                                          |
|                                              │  Headers:                                |
|                                              │  - x-user-role: Receptionist/Doctor/Admin|
|                                              │  - Authorization: Bearer <role>          |
+──────────────────────────────────────────────┼──────────────────────────────────────────+
                                               │
                                 HTTP REST Calls on Port 5000
                                 (CORS Enabled, JSON Payload)
                                               │
+──────────────────────────────────────────────▼──────────────────────────────────────────+
|                              LOCAL REST API BACKEND                                     |
|                                                                                         |
|   [ Server: server.js ]                                                                 |
|         │                                                                               |
|         ├── Middleware (auth.js)       ──► Simulates Cognito RBAC (Checks Role Whitelist)|
|         ├── Middleware (validator.js)  ──► Validates fields, formats, and phone numbers |
|         │                                                                               |
|         └── Route Handlers:                                                             |
|               ├── /api/patients        ──► Register & Search Fictional Profiles         |
|               ├── /api/doctors         ──► Manage Staff Roster & Availability           |
|               ├── /api/appointments    ──► Double-Booking Conflict Prevention (409)     |
|               └── /api/records         ──► Doctor-Only S3 Presigned URL Generator       |
|                                                                                         |
|   [ Local DB Adapter: db.js ]                                                           |
|         └── SQLite (Local Mode) / Amazon RDS MySQL (Cloud Ready)                        |
+-----------------------------------------------------------------------------------------+
```

---

## 3. Key Components Added in Step 4

### 1. Frontend API Client ([`frontend/js/api.js`](file:///d:/SATHISH/host/frontend/js/api.js))
- Manages all network communications with `http://127.0.0.1:5000/api`.
- Automatically injects Cognito authentication headers (`x-user-role`, `Authorization: Bearer <role>`) into every outgoing request based on the currently selected UI role.
- Dynamically probes backend health and updates the header badge:
  - 🟢 **`API: Live (Port 5000)`** when the backend is active.
  - 🟠 **`API: Standalone Demo`** if running without the backend server.

### 2. Frontend Application Integration ([`frontend/js/app.js`](file:///d:/SATHISH/host/frontend/js/app.js))
- Connected all form submissions and button clicks to live backend endpoints.
- Handled backend error codes directly in the UI:
  - **`409 Conflict`**: If the backend detects duplicate doctor/date/time bookings, the frontend extracts the server conflict message and flags a red toast alert.
  - **`403 Forbidden`**: If an unauthorized role attempts an admin or doctor action, the UI displays a permission denial alert.
  - **`400 Bad Request`**: Validation errors returned from backend are displayed clearly.

### 3. Unified Local Launcher ([`run_local.js`](file:///d:/SATHISH/host/run_local.js) / [`run_local.bat`](file:///d:/SATHISH/host/run_local.bat))
- A single command starts both the **Backend REST API** (port 5000) and the **Frontend Web Server** (port 3000) with zero external setup required.

### 4. End-to-End Automated Test Runner ([`test_e2e_integration.js`](file:///d:/SATHISH/host/test_e2e_integration.js))
- Validates the complete multi-module lifecycle in 11 sequential test steps.

---

## 4. How to Run the Integrated System Locally

### Step 1: Start Both Servers with One Command
Open a terminal in `D:\SATHISH\host` and run:
```powershell
node run_local.js
```
*(On Windows, you can also simply double-click [`run_local.bat`](file:///d:/SATHISH/host/run_local.bat))*

Output:
```
================================================================
 🏥  Cloud-Based Hospital Management System (Academic Demo)    
================================================================
 🚀 Frontend Web UI:      http://localhost:3000
 ⚙️  Backend REST API:     http://localhost:5000/api
 🔍 API Health Probe:     http://localhost:5000/api/health
----------------------------------------------------------------
 Demo Accounts & Roles:
   - Receptionist:  Sarah Jenkins   (Register patients, book slots)
   - Doctor:        Dr. S. Connor   (Inspect private S3 records)
   - Administrator: Marcus Wright   (Manage physician roster)
----------------------------------------------------------------
 Press Ctrl+C in this terminal to shut down both servers cleanly.
================================================================
```

### Step 2: Open the Web Application
Open your browser and navigate to:
```
http://localhost:3000
```
Notice the top badge shows: 🟢 **`API: Live (Port 5000)`**.

---

## 5. End-to-End Demo Workflow to Practice for Your Project Review

Follow this exact flow during your academic demo or presentation:

1. **Sign in as Receptionist (Default)**:
   - Go to **Patients** tab $\rightarrow$ Fill out the form to register `Bruce Wayne (Demo)`, DOB `1980-04-17`, Phone `+1 555-0100`.
   - Click **Save Patient Profile** $\rightarrow$ Notice patient ID `P105` generated by the backend and listed immediately in the directory.
2. **Switch to Administrator**:
   - Use the **Switch Role** dropdown $\rightarrow$ Choose **Administrator**.
   - Go to **Doctors** tab $\rightarrow$ Add `Dr. Stephen Strange, MD`, Specialty `Neurology`.
   - Click **Register Doctor to Roster** $\rightarrow$ Doctor `D205` is added to the database.
   - Click **Toggle Status** next to a doctor $\rightarrow$ Status switches between `AVAILABLE` and `ON_LEAVE`.
3. **Switch back to Receptionist to Book Appointment**:
   - Go to **Appointments** tab.
   - Select Patient: `P101 - Jane Doe (Demo)`, Doctor: `Dr. Sarah Connor`, Date: `2026-12-15`, Slot: `10:00 - 10:30 AM`.
   - Click **Confirm Booking & Notify** $\rightarrow$ Booking `APT-1004` confirmed; notice the simulated **AWS SNS alert** notification.
4. **Demonstrate Conflict / Double-Booking Prevention**:
   - Without leaving the page, select a different patient (e.g. `P102 - Alex Vance`).
   - Select the **exact same doctor** (`Dr. Sarah Connor`), **same date** (`2026-12-15`), and **same slot** (`10:00 - 10:30 AM`).
   - Notice the live conflict warning appears immediately: `⚠️ Duplicate Slot Conflict!`.
   - If submitted, the backend rejects the request with **`409 Conflict`**.
5. **Switch to Doctor to Inspect Medical Records**:
   - Switch role to **Doctor** $\rightarrow$ Click **Medical Records** tab.
   - Observe that the HIPAA-protected records portal unlocks.
   - Click **Inspect S3 URL** $\rightarrow$ Preview the simulated **Amazon S3 Presigned URL** valid for 15 minutes.
6. **Show Security Restriction (RBAC Defense)**:
   - Switch role back to **Receptionist** or **Administrator** and try to view **Medical Records** $\rightarrow$ Observe the **`403 Forbidden`** access denial screen.

---

## 6. Automated Integration Test Results
All 11 integrated test steps passed:
```
  ✅ [PASS] 1. REST API backend responds to Health Check with status UP
  ✅ [PASS] 2. Receptionist registers patient "John Wick (Demo)" with validation
  ✅ [PASS] 3. Fetch patient list and verify registered patient exists in SQLite/MySQL
  ✅ [PASS] 4. Administrator adds "Dr. Leonard McCoy, MD" (Orthopedics) to roster
  ✅ [PASS] 5. Enforce RBAC: Receptionist attempting to add Doctor receives 403 Forbidden
  ✅ [PASS] 6. Administrator toggles doctor status to ON_LEAVE and then AVAILABLE
  ✅ [PASS] 7. Receptionist books appointment for registered patient with new doctor
  ✅ [PASS] 8. Conflict Engine: Second booking for exact same doctor, date & slot blocked with 409
  ✅ [PASS] 9. Doctor role view restricts appointments to only assigned consultations
  ✅ [PASS] 10. Medical Records Guard: Receptionist receives 403 Forbidden with HIPAA note
  ✅ [PASS] 11. Doctor generates temporary 15-minute Amazon S3 Presigned URL for demo record
```
