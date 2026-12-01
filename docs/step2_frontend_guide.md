# Step 2: Frontend Screens, Navigation & RBAC Flow

## 1. Overview
The frontend is built as a clean, responsive Single-Page Application (SPA) located in the [`frontend/`](file:///d:/SATHISH/host/frontend) directory. It operates with zero heavy dependencies or complex build configurations—enabling instant local testing in any browser and ready for direct hosting on **Amazon S3 + CloudFront** in Step 6.

---

## 2. Directory Structure
```
frontend/
├── index.html          # Semantic HTML5 layout with all 6 modular screens
├── css/
│   └── styles.css      # Custom hospital styling, status pills, and toast animations
├── js/
│   ├── data.js         # Initial mock database (Fictional Patients, Doctors, Appointments, S3 Keys)
│   ├── auth.js         # Amazon Cognito simulation & Role-Based Access Control (RBAC) engine
│   └── app.js          # View routing, form validation, conflict detection, and modals
└── serve.js            # Optional zero-dependency local Node.js HTTP server
```

---

## 3. Implemented Modules & Screens

### 1. Header & Dynamic Navigation
- **Branding**: CloudHMS (St. Jude Community Hospital Demo).
- **Cognito Role Switcher**: Quick toggle between the 3 academic roles:
  - `Receptionist` (Default)
  - `Doctor`
  - `Administrator`
- **Dynamic Access Indicator**: Visual banner updates dynamically reflecting permissions and Cognito user groups.

### 2. View 1: Operational Dashboard (`#view-dashboard`)
- **KPI Metrics**: Real-time counters for Total Registered Patients, Active Doctors on duty, Today's Scheduled Appointments, and KMS-encrypted S3 Documents.
- **Today's Schedule Table**: Lists active appointments with status badges (`CONFIRMED`, `PENDING`).
- **Quick Action Shortcuts**: Direct shortcuts to register patients or book slots.

### 3. View 2: Patient Registration & Directory (`#view-patients`)
- **Add Patient Form** (Guarded: Receptionist only):
  - Fields: Full Name, Date of Birth, Demo Phone (`555-xxxx`), Emergency Notes.
  - Generates auto-incremented `P10x` IDs.
  - Automatically locks and warns non-receptionist roles.
- **Live Search & Filter**: Search patients in real time by name or ID.
- **"Book Appt" Action**: Quickly opens the booking view with the chosen patient pre-selected.

### 4. View 3: Doctor Roster & Availability (`#view-doctors`)
- **Add Doctor Form** (Guarded: Administrator only):
  - Fields: Physician Name, Specialty/Department, and Availability Status (`AVAILABLE` vs `ON_LEAVE`).
  - Read-only warning displayed when signed in as Receptionist or Doctor.
- **Roster Directory Table**: Shows specialty badges and availability pills.
- **Status Toggle**: Admin action to toggle doctor availability on/off.

### 5. View 4: Appointment Booking & Conflict Engine (`#view-appointments`)
- **Booking Form**:
  - Dropdown selectors populated directly from the patient directory and active doctor roster.
  - Date and time slot selectors.
- **Real-Time Double-Booking Conflict Engine**:
  - Live listener checks `(doctor_id + appointment_date + time_slot)`.
  - If occupied, the status indicator turns red (`Duplicate Slot Conflict!`) and locks the submit button.
  - If free, the indicator shows green (`Slot Available`).
- **Simulated Notification Workflow**:
  - Upon successful booking, triggers a simulated Amazon SNS email dispatch alert.

### 6. View 5: Medical Records Portal (`#view-records`)
- **Doctor-Exclusive Access (Strict RBAC)**:
  - If accessed as **Receptionist** or **Administrator**, displays an explicit **`403 Forbidden`** security denial screen explaining IAM/Cognito group restrictions.
  - If accessed as **Doctor**, opens the private records table.
- **Zero Public Data Flow**:
  - Displays encrypted S3 object keys (e.g., `records/p101/2026-11-ecg_resting_scan.pdf`).
  - Clicking **"Inspect S3 URL"** opens the Presigned URL modal demonstrating SigV4 temporary expiring links (900 seconds / 15 minutes).

---

## 4. How to Test Locally

### Method A: Direct Browser File (Fastest)
Simply open the file directly in Google Chrome, Microsoft Edge, or Firefox:
```
file:///D:/SATHISH/host/frontend/index.html
```

### Method B: Via Node.js Static Server
Open a terminal in `D:\SATHISH\host\frontend` and run:
```powershell
node serve.js
```
Then visit: `http://localhost:3000`

---

## 5. Test Cases Verified in Step 2
1. **Switch Roles**: Switch between Receptionist, Doctor, and Administrator in the top right.
2. **Test Permission Lock**:
   - As Receptionist, try to add a doctor on the Doctors tab $\rightarrow$ Form is locked.
   - Switch to Administrator $\rightarrow$ Form is unlocked, submit a new doctor.
3. **Register Patient**: Register `Jane Doe (Demo)`. Observe patient count increment and appear in dropdowns.
4. **Test Double-Booking Prevention**:
   - Try booking Dr. Sarah Connor on `2026-11-28` at `09:30 - 10:00 AM` $\rightarrow$ Red alert appears, blocking submission!
   - Change time slot to `11:00 - 11:30 AM` $\rightarrow$ Green confirmation appears, booking succeeds.
5. **Test Medical Records Guard**:
   - As Receptionist, click "Medical Records" $\rightarrow$ 403 Forbidden page is shown.
   - Switch to Doctor $\rightarrow$ Records appear. Click "Inspect S3 URL" to preview the presigned AWS S3 link.
