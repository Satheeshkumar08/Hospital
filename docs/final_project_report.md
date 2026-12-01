# Cloud-Based Hospital Management System (CloudHMS)
## Final Year Academic Project Report

> **Disclaimer:** This is an academic demonstration prototype. All patient profiles, contact numbers, appointments, and PDF documents are strictly fictional demo data.

---

## 1. Abstract
Small and mid-sized hospitals frequently rely on paper registers or isolated local desktop software for patient intake, doctor scheduling, and clinical record storage. These legacy approaches create data silos, risk appointment double-bookings, expose sensitive medical files to weak access controls, and require expensive on-premises server maintenance.

**CloudHMS** is a secure, serverless, cost-optimized web application built on **Amazon Web Services (AWS)**. The system separates presentation, identity, compute, relational data, document storage, and asynchronous notifications into managed AWS services:
- **Amazon S3 + CloudFront (OAC)** serves the Single-Page Application over HTTPS.
- **Amazon Cognito User Pools** and **API Gateway JWT Authorizers** enforce backend Role-Based Access Control (RBAC) across three roles: `Administrator`, `Receptionist`, and `Doctor`.
- **AWS Lambda** inside private VPC subnets executes REST API logic and retrieves database credentials dynamically from **AWS Secrets Manager**.
- **Amazon RDS for MySQL** stores normalized relational entities in a private subnet with encryption at rest.
- **Private Amazon S3 + AWS KMS** stores demo medical documents with zero public URLs, granting doctors temporary **15-minute SigV4 Presigned URLs**.
- **Amazon SNS** and **Amazon EventBridge** power event-driven appointment confirmations and daily reminders, while **Amazon CloudWatch** captures structured JSON logs and triggers error alarms.

---

## 2. Problem Statement & Objectives

### Problem Statement
Manual or on-premises hospital management workflows suffer from:
1. **Scheduling Conflicts:** Lack of atomic slot checks leads to double-booked doctor consultations.
2. **Insecure Document Sharing:** Storing medical files in public folders or unencrypted shares risks unauthorized exposure.
3. **UI-Only Access Controls:** Weak systems hide buttons in the frontend without validating permissions at the backend API layer.
4. **High Infrastructure Overhead:** Provisioning always-on VMs and managing database backups increases cost for small clinics.

### Objectives
- Provide role-specific workflows for **Administrators**, **Receptionists**, and **Doctors**, enforced strictly on the backend.
- Prevent duplicate bookings for the same doctor, date, and time slot (`HTTP 409 Conflict`).
- Keep medical documents completely private in S3 with KMS encryption and short-lived presigned access.
- Automate appointment confirmations and scheduled daily reminders without polling servers.
- Maintain full observability via CloudWatch Logs and stay within AWS Free Tier guardrails (\$5.00/month budget).

---

## 3. System Requirements

### Functional Requirements
1. **FR-01 Authentication & RBAC:** Users sign in via Amazon Cognito and belong to `Administrator`, `Receptionist`, or `Doctor` groups. Every API call validates JWT group claims in AWS Lambda.
2. **FR-02 Patient Registration:** Receptionists register fictional patient profiles (`patient_id`, `full_name`, `date_of_birth`, `phone_demo`, `emergency_notes`) and search the directory.
3. **FR-03 Doctor Management:** Administrators add doctors, assign specialties, and toggle availability (`AVAILABLE` / `ON_LEAVE`).
4. **FR-04 Appointment Scheduling:** Receptionists select patient, available doctor, date, and time slot. Backend rejects collisions (`409 Conflict`). Doctors view assigned appointments and update statuses.
5. **FR-05 Medical Records:** Database stores metadata and private S3 object keys (`records/p101/...`). Only `Doctor` users can list records or generate 15-minute presigned URLs.
6. **FR-06 Event-Driven Notifications:** Confirming a booking publishes an event to Amazon SNS; an EventBridge cron rule runs a daily reminder Lambda.

### Non-Functional Requirements
- **Security:** TLS in transit (CloudFront HTTPS, API Gateway), KMS encryption at rest (RDS & S3), Secrets Manager for DB passwords, private VPC subnets for RDS, and least-privilege IAM policies.
- **Observability:** Single-line structured JSON logs in CloudWatch Logs with metric filters and SNS-backed error alarms.
- **Cost Efficiency:** Serverless pay-per-request compute, `db.t3.micro` Single-AZ RDS, 14-day CloudWatch log retention, and \$5/month AWS Budget alert.

---

## 4. Use-Case Diagram

```mermaid
flowchart LR
    Admin(["Administrator"])
    Recep(["Receptionist"])
    Doc(["Doctor"])
    Timer(["EventBridge Cron\n(Daily 08:00 UTC)"])

    subgraph CloudHMS["Cloud-Based Hospital Management System"]
        UC1["Sign In via Cognito"]
        UC2["Manage Doctors & Availability"]
        UC3["Trigger / Inspect CloudWatch Errors & Logs"]
        UC4["Register & Search Patients"]
        UC5["Book Appointment\n(Duplicate Slot Check)"]
        UC6["Trigger SNS Booking Confirmation"]
        UC7["View Assigned Appointments\n& Update Status"]
        UC8["Access Private Medical Records\n(15-min S3 Presigned URL)"]
        UC9["Dispatch Daily Appointment Reminders"]
    end

    Admin --> UC1
    Admin --> UC2
    Admin --> UC3

    Recep --> UC1
    Recep --> UC4
    Recep --> UC5
    UC5 -.->|includes| UC6

    Doc --> UC1
    Doc --> UC7
    Doc --> UC8

    Timer --> UC9
```

---

## 5. AWS Cloud Architecture Diagram

```mermaid
flowchart TD
    User(["Web Browser\n(Admin / Receptionist / Doctor)"])

    subgraph Edge["Frontend & Identity"]
        CF["Amazon CloudFront\n(HTTPS CDN + OAC)"]
        S3Web[("Amazon S3\nStatic Web App\n(Private Bucket)")]
        Cognito["Amazon Cognito\nUser Pool & Groups"]
        CF --> S3Web
    end

    subgraph ServerlessAPI["API & Compute Layer (Private VPC Subnets)"]
        APIGW["Amazon API Gateway\n(HTTP API + JWT Authorizer)"]
        LambdaAPI["AWS Lambda\n(cloudhms-backend-api)"]
        LambdaRem["AWS Lambda\n(reminder-worker)"]
        APIGW --> LambdaAPI
    end

    subgraph DataLayer["Data & Security"]
        RDS[("Amazon RDS MySQL\ndb.t3.micro Private Subnet")]
        Secrets["AWS Secrets Manager\n(DB Credentials)"]
        S3Docs[("Amazon S3 Private Bucket\nMedical PDFs + KMS Key")]
        KMS["AWS KMS\n(Encryption Keys)"]
    end

    subgraph EventsObs["Notifications & Monitoring"]
        EB["Amazon EventBridge\n(Daily Cron Rule)"]
        SNS["Amazon SNS\n(Email Alerts)"]
        CW["Amazon CloudWatch\n(Logs, Metric Filters, Alarms)"]
    end

    User -->|"HTTPS"| CF
    User -->|"Authenticate (JWT)"| Cognito
    User -->|"REST + Bearer JWT"| APIGW
    APIGW -.->|"Verify JWKS"| Cognito

    LambdaAPI -->|"GetSecretValue"| Secrets
    LambdaAPI -->|"MySQL Port 3306"| RDS
    LambdaAPI -->|"Sign 15-min URL"| S3Docs
    LambdaAPI -->|"Publish Confirmation"| SNS
    LambdaAPI -.->|"JSON Logs"| CW

    EB -->|"Invoke Daily"| LambdaRem
    LambdaRem -->|"Query Confirmed"| RDS
    LambdaRem -->|"Publish Reminders"| SNS
    LambdaRem -.->|"JSON Logs"| CW

    RDS -.->|"Encrypted"| KMS
    S3Docs -.->|"Encrypted"| KMS
    CW -->|"Alarm Action"| SNS
```

---

## 6. Database Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    USERS {
        int user_id PK
        string cognito_sub
        string username
        string email
        enum role "Administrator | Receptionist | Doctor"
        timestamp created_at
    }

    PATIENTS {
        varchar patient_id PK "e.g. P101"
        varchar full_name
        date date_of_birth
        varchar phone_demo
        text emergency_notes
        timestamp created_at
    }

    DOCTORS {
        varchar doctor_id PK "e.g. D201"
        varchar doctor_name
        varchar specialty
        enum availability_status "AVAILABLE | ON_LEAVE"
        timestamp created_at
    }

    APPOINTMENTS {
        varchar appointment_id PK "e.g. APT-1001"
        varchar patient_id FK
        varchar doctor_id FK
        date appointment_date
        varchar time_slot
        enum status "PENDING | CONFIRMED | COMPLETED | CANCELLED"
        timestamp created_at
    }

    MEDICAL_RECORDS {
        varchar record_id PK "e.g. REC-701"
        varchar patient_id FK
        varchar doctor_id FK
        varchar record_title
        varchar file_key "Private S3 Key"
        timestamp created_at
    }

    PATIENTS ||--o{ APPOINTMENTS : "has"
    DOCTORS ||--o{ APPOINTMENTS : "assigned_to"
    PATIENTS ||--o{ MEDICAL_RECORDS : "owns"
    DOCTORS ||--o{ MEDICAL_RECORDS : "references"
```

---

## 7. Implementation Summary & Technology Stack

| Layer | Technology / Service | Source Location |
| :--- | :--- | :--- |
| **Frontend UI** | HTML5, Tailwind CSS, Vanilla JS (SPA) | [`frontend/`](../frontend) |
| **Local API Server** | Node.js Native HTTP + SQLite (`node:sqlite`) | [`backend/src/`](../backend/src) |
| **AWS Lambda Backend** | Node.js 20.x, `mysql2`, AWS SDK v3 (`@aws-sdk/*`) | [`backend/lambda/`](../backend/lambda) |
| **Relational Schema** | MySQL 8.0 DDL & Fictional Seed Data | [`backend/database/schema.sql`](../backend/database/schema.sql) |
| **Infrastructure as Code** | Terraform (`vpc`, `rds`, `secrets`, `iam`, `lambda`, `api_gateway`, `frontend_s3_cloudfront`, `cognito`, `storage_notifications`, `monitoring_cloudwatch`) | [`infra/terraform/`](../infra/terraform) |

---

## 8. Test Cases & Verification Results

All automated test suites verify functional behavior, role-based security boundaries, private S3 constraints, SNS/EventBridge notifications, and CloudWatch error logging:

| Test Case | Module / Security Check | Expected Result | Status |
| :--- | :--- | :--- | :---: |
| **TC-1** | Register patient (`POST /api/patients` as Receptionist) | `201 Created`, patient ID generated | **PASS** |
| **TC-2** | Add doctor (`POST /api/doctors` as Administrator) | `201 Created`, doctor added to roster | **PASS** |
| **TC-3** | Book available slot (`POST /api/appointments`) | `201 Created`, status `CONFIRMED` + SNS event | **PASS** |
| **TC-4** | Block duplicate slot (same doctor + date + slot) | `409 Conflict`, double booking prevented | **PASS** |
| **TC-5** | Protected endpoint without sign-in | `401 Unauthorized`, data hidden | **PASS** |
| **TC-6** | Receptionist attempts Admin-only `POST /api/doctors` | `403 Forbidden`, blocked by backend RBAC | **PASS** |
| **TC-7** | Uploaded record stays private | `403` for Receptionist/Admin; 15-min signed URL for Doctor | **PASS** |
| **TC-8** | EventBridge reminder worker test | Queries confirmed appointments & logs/sends SNS alerts | **PASS** |
| **TC-9** | Forced backend error (`GET /api/debug/force-error`) | Returns `500` and logs structured JSON `ERROR` to CloudWatch | **PASS** |

---

## 9. Conclusion & Future Enhancements
CloudHMS demonstrates how a small hospital can achieve high security, automated scheduling conflict prevention, private clinical document storage, and zero-server-maintenance scalability on AWS within Free Tier cost limits.

**Future Scope:**
- Real SMS gateway integration via Amazon Pinpoint or Twilio alongside SNS email.
- Automated PDF generation for prescriptions and billing invoices stored in private S3.
- Multi-clinic tenant isolation and HL7/FHIR data exchange APIs.
