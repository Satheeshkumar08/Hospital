# Cloud-Based Hospital Management System (Academic Demo)
## Step 1: Requirements Specification, Screen Wireframes & System Architecture

---

### 1. Project Abstract & Problem Statement
Traditional paper-based or on-premises hospital management systems suffer from high maintenance overhead, lack of scalability, and data accessibility challenges. This project implements a secure, scalable, and cost-efficient **Cloud-Based Hospital Management System (HMS)** using Amazon Web Services (AWS) serverless and managed cloud services. 

Designed as an academic prototype, the system manages patient registration, doctor schedules, appointment bookings with conflict detection, medical record references with private document storage, and automated notification workflows. All patient data is strictly fictional.

---

### 2. System Requirements Specification (SRS)

#### 2.1 Functional Requirements (FR)
- **FR-01: Authentication & Role-Based Access Control (RBAC)**
  - Support three roles: **Administrator**, **Receptionist**, and **Doctor**.
  - Enforce role validation on backend endpoints (AWS Lambda), not solely on frontend UI toggles.
- **FR-02: Patient Management**
  - Receptionists can register new patients with fictional demo data (Name, Date of Birth, Demo Contact).
  - Search and view patient profiles with unique Patient IDs.
- **FR-03: Doctor Management**
  - Administrators can add doctors, assign specialties/departments, and set availability statuses (Active / On-Leave).
  - Receptionists and Patients can view available doctors and their operational hours.
- **FR-04: Appointment Scheduling & Conflict Prevention**
  - Book appointments for a patient with a selected doctor, date, and specific time slot.
  - Automatically detect and reject duplicate bookings (same doctor + same date + same slot).
  - Track appointment statuses (`PENDING`, `CONFIRMED`, `COMPLETED`, `CANCELLED`).
- **FR-05: Medical Records Reference (Zero Public Data Exposure)**
  - Store metadata (Record title, date, doctor/patient reference) in MySQL.
  - Store actual demo documents (PDF/images) in a private S3 bucket.
  - Generate time-limited AWS S3 Presigned URLs for authenticated doctors to inspect records.
- **FR-06: Event-Driven Notifications**
  - Automatically publish an appointment confirmation event to Amazon SNS upon booking.
  - Send email confirmation to the demo contact address.

#### 2.2 Non-Functional Requirements (NFR)
- **NFR-01: Security (Least Privilege & Defense-in-Depth)**
  - Data encrypted in transit via TLS (HTTPS).
  - Data encrypted at rest in Amazon RDS and Amazon S3 using AWS KMS.
  - MySQL database hosted inside a private VPC subnet with no public IP.
- **NFR-02: Cost Optimization (Free Tier Guardrails)**
  - Leverage AWS Lambda and API Gateway pay-per-request model.
  - Amazon RDS MySQL runs on `db.t3.micro` or `db.t4g.micro` (Free Tier eligible).
  - Enforce an AWS Budget Alert at $5.00/month.
- **NFR-03: Observability**
  - Structured logs emitted to Amazon CloudWatch for debugging, audit trails, and error tracing.

---

### 3. Role-Based Access Control (RBAC) Matrix

| Module / Operation | Administrator | Receptionist | Doctor |
| :--- | :---: | :---: | :---: |
| **Login / Logout** | Yes | Yes | Yes |
| **Manage Doctors (Create / Edit)** | **Yes** | Read Only | Read Only |
| **Register / Edit Patients** | No | **Yes** | Read Only |
| **Book / Reschedule Appointments** | Read Only | **Yes** | View Assigned |
| **Update Appointment Status** | Read Only | Yes | **Yes** |
| **View Medical Records References** | No | No | **Yes** |
| **Download / View Demo Documents (Presigned URL)** | No | No | **Yes** |
| **System Audit Logs & CloudWatch** | **Yes** | No | No |

---

### 4. Screen Wireframe Sketches

#### Screen 1: Login Screen (`/login.html`)
```
+--------------------------------------------------------------+
|             Cloud Hospital Management System                 |
+--------------------------------------------------------------+
|                                                              |
|                     +----------------------+                 |
|                     |     Secure Sign In   |                 |
|                     +----------------------+                 |
|                     | Username / Email     |                 |
|                     | [ admin@demo.local ] |                 |
|                     | Password             |                 |
|                     | [ **************** ] |                 |
|                     | Role Selection       |                 |
|                     | [ Receptionist    v] |                 |
|                     |                      |                 |
|                     | [   Sign In Button ] |                 |
|                     +----------------------+                 |
|                                                              |
|        [Academic Demo Only - Fictional Data Only]            |
+--------------------------------------------------------------+
```

#### Screen 2: Navigation & Dashboard (`/dashboard.html`)
```
+--------------------------------------------------------------+
| [HMS Cloud]   Dashboard | Patients | Doctors | Appointments  | User: John (Receptionist) [Logout]
+--------------------------------------------------------------+
| QUICK STATS                                                  |
| +------------------+  +------------------+  +--------------+ |
| | Total Patients   |  | Today's Appts    |  | Active Docs  | |
| |       48         |  |        12        |  |      6       | |
| +------------------+  +------------------+  +--------------+ |
|                                                              |
| TODAY'S APPOINTMENTS SCHEDULE                                |
| Time   | Patient Name    | Doctor          | Status  | Action|
| -------+-----------------+-----------------+---------+-------+
| 09:30  | John Doe (Demo) | Dr. Smith (Card)| CONFIRM | [View]|
| 10:15  | Jane Ray (Demo) | Dr. Lee (Pedia) | PENDING | [Edit]|
+--------------------------------------------------------------+
```

#### Screen 3: Patient Registration & Directory (`/patients.html`)
```
+--------------------------------------------------------------+
| [HMS Cloud]   Patients > Register New Patient                |
+--------------------------------------------------------------+
| +-- Register Patient Form ---------------------------------+ |
| | Full Name:      [ Jane Doe (Fictional)                 ] | |
| | Date of Birth:  [ 1992-05-14                           ] | |
| | Contact Phone:  [ +1-555-0192 (Demo)                   ] | |
| | Emergency Note: [ Mild allergies                       ] | |
| |                 [ Submit Patient Registration ]          | |
| +----------------------------------------------------------+ |
|                                                              |
| REGISTERED PATIENT DIRECTORY                                 |
| ID   | Name               | DOB        | Phone (Demo)| Action|
| -----+--------------------+------------+-------------+-------+
| P101 | Jane Doe (Demo)    | 1992-05-14 | 555-0192    | [Book]|
| P102 | Alex Vance (Demo)  | 1985-11-20 | 555-0144    | [Book]|
+--------------------------------------------------------------+
```

#### Screen 4: Doctor Directory & Availability (`/doctors.html`)
```
+--------------------------------------------------------------+
| [HMS Cloud]   Doctor Directory & Schedules                   |
+--------------------------------------------------------------+
| [ + Add New Doctor (Admin Only) ]                            |
|                                                              |
| ID   | Doctor Name      | Specialty      | Status   | Actions|
| -----+------------------+----------------+----------+--------+
| D201 | Dr. Sarah Connor | Cardiology     | AVAILABLE| [Edit] |
| D202 | Dr. Bruce Banner | Pediatrics     | ON-LEAVE | [Edit] |
| D203 | Dr. Clara Oswald | General Medicine| AVAILABLE| [Edit]|
+--------------------------------------------------------------+
```

#### Screen 5: Appointment Booking (`/appointments.html`)
```
+--------------------------------------------------------------+
| [HMS Cloud]   Book New Appointment                           |
+--------------------------------------------------------------+
| Select Patient: [ P101 - Jane Doe (Demo)                  v] |
| Select Doctor:  [ D201 - Dr. Sarah Connor (Cardiology)    v] |
| Select Date:    [ 2026-12-01                             v] |
| Available Slot: [ 10:00 AM - 10:30 AM                     v] |
|                                                              |
| [!] Double-booking check: Active                             |
|                                                              |
| [ Confirm Booking & Send Reminder Notification ]             |
|                                                              |
| Notification Preview: "Email alert will be sent to demo email"|
+--------------------------------------------------------------+
```

#### Screen 6: Doctor Medical Records Portal (`/records.html`)
```
+--------------------------------------------------------------+
| [HMS Cloud]   Doctor Portal > Patient Medical Records        |
+--------------------------------------------------------------+
| Filter by Patient ID: [ P101 ] [ Search ]                    |
|                                                              |
| Record ID | Patient   | Record Title     | Date       | File |
| ----------+-----------+------------------+------------+------+
| REC-901   | Jane Doe  | Demo ECG Report  | 2026-11-20 | [Get]|
| REC-902   | Jane Doe  | Blood Count Test | 2026-11-25 | [Get]|
|                                                              |
| [*] Clicking [Get] requests a short-lived presigned AWS S3   |
|     download URL valid for 15 minutes.                       |
+--------------------------------------------------------------+
```

---

### 5. AWS Cloud Architecture Diagram

```mermaid
flowchart TD
    User(["Client Web Browser\n(Admin / Receptionist / Doctor)"])
    
    subgraph FrontendHosting["Frontend Layer"]
        CF["Amazon CloudFront (CDN / HTTPS)"]
        S3Front["Amazon S3 Bucket\n(Static Web App: HTML/CSS/JS)"]
        CF --> S3Front
    end

    subgraph AuthLayer["Authentication & Authorization"]
        Cognito["Amazon Cognito User Pool\n(User Directory & JWT with Role Groups)"]
    end

    subgraph APILayer["API & Ingress"]
        APIGW["Amazon API Gateway\n(REST API + Cognito Authorizer)"]
    end

    subgraph ComputeLayer["Backend Compute Layer"]
        Lambda["AWS Lambda\n(Python/Node.js Microservices)"]
    end

    subgraph StorageLayer["Data & Document Persistence"]
        subgraph VPC["Isolated AWS VPC"]
            subgraph PrivateSubnet["Private Database Subnet"]
                RDS[("Amazon RDS MySQL\n(db.t3.micro / Encrypted)")]
            end
        end
        S3Docs[("Amazon S3 Bucket\n(Private Encrypted Demo Docs)")]
        Secrets["AWS Secrets Manager\n(Database Credentials)"]
    end

    subgraph EventLayer["Asynchronous Event Workflows"]
        EventBridge["Amazon EventBridge\n(Scheduled Reminders & Events)"]
        SNS["Amazon SNS\n(Email Notifications)"]
    end

    subgraph ObservabilityLayer["Management & Observability"]
        CloudWatch["Amazon CloudWatch\n(Logs, Alarms & Metrics)"]
        KMS["AWS KMS\n(Customer Managed Key Encryption)"]
    end

    %% Client Interactions
    User -->|"1. Load Web App (HTTPS)"| CF
    User -->|"2. Authenticate & Obtain JWT"| Cognito
    User -->|"3. REST API Requests + Bearer Token"| APIGW

    %% API Gateway to Backend
    APIGW -->|"Validate Token"| Cognito
    APIGW -->|"Forward Request"| Lambda

    %% Backend Interactions
    Lambda -->|"Retrieve DB Secret"| Secrets
    Lambda -->|"Read/Write Query"| RDS
    Lambda -->|"Generate S3 Presigned URL"| S3Docs
    Lambda -->|"Publish Booking Event"| SNS
    EventBridge -->|"Trigger Daily Reminder"| Lambda
    
    %% Security & Logs
    Lambda -.->|"Send Logs"| CloudWatch
    RDS -.->|"KMS Encrypted"| KMS
    S3Docs -.->|"KMS Encrypted"| KMS
```

---

### 6. Database Entity-Relationship (ER) Model

```mermaid
erDiagram
    USERS {
        int user_id PK
        string username
        string role "ADMIN | RECEPTIONIST | DOCTOR"
        string email
        datetime created_at
    }

    PATIENTS {
        int patient_id PK
        string full_name
        date date_of_birth
        string phone_demo
        text emergency_notes
        datetime created_at
    }

    DOCTORS {
        int doctor_id PK
        string doctor_name
        string specialty
        string availability_status "AVAILABLE | ON_LEAVE"
        datetime created_at
    }

    APPOINTMENTS {
        int appointment_id PK
        int patient_id FK
        int doctor_id FK
        date appointment_date
        string time_slot "e.g. 09:30-10:00"
        string status "PENDING | CONFIRMED | COMPLETED | CANCELLED"
        datetime created_at
    }

    MEDICAL_RECORDS {
        int record_id PK
        int patient_id FK
        int doctor_id FK
        string record_title
        string file_key "S3 Key (e.g. records/p101/ecg.pdf)"
        datetime created_at
    }

    PATIENTS ||--o{ APPOINTMENTS : "books"
    DOCTORS ||--o{ APPOINTMENTS : "assigned to"
    PATIENTS ||--o{ MEDICAL_RECORDS : "owns"
    DOCTORS ||--o{ MEDICAL_RECORDS : "uploads/references"
```

---

### 7. Cost Guardrails & Free Tier Guidelines
Before provisioning any AWS infrastructure:
1. **Set Up an AWS Budget**:
   - Budget Amount: `$5.00/month`
   - Alert Threshold: 80% ($4.00) and 100% ($5.00) sent to your personal email.
2. **Resource Right-Sizing**:
   - RDS: `db.t3.micro` or `db.t4g.micro` Single-AZ (eligible for 750 hours/month Free Tier for 12 months).
   - Lambda: 1 million free invocations/month.
   - S3: 5 GB Standard Storage free.
   - CloudWatch: 10 custom metrics and 5 GB log ingestion free.
3. **De-provisioning Plan**:
   - At the conclusion of project evaluation and demo, all RDS instances, Lambda functions, and S3 buckets will be cleanly torn down to guarantee zero ongoing charges.
