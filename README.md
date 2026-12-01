# Cloud-Based Hospital Management System (CloudHMS)

A beginner-friendly, serverless **Final-Year Academic Project Prototype** built with **HTML/Tailwind CSS/JavaScript**, **Node.js**, and **AWS** (S3 + CloudFront, API Gateway, AWS Lambda, Amazon RDS MySQL, Secrets Manager, Cognito, SNS, EventBridge, KMS, and CloudWatch).

> **Academic Demo Disclaimer:** Uses strictly fictional demo data only (`Jane Doe (Demo)`, `+1 555-0145`, etc.). Never enter real patient or protected health information.

---

## Project Architecture

- **Frontend:** Static Single-Page Application hosted on private **Amazon S3** + **Amazon CloudFront (HTTPS + OAC)**
- **Authentication & RBAC:** **Amazon Cognito User Pools** (`Administrator`, `Receptionist`, `Doctor`) + **API Gateway JWT Authorizer**
- **Backend API:** **Amazon API Gateway** $\rightarrow$ **AWS Lambda** (Node.js 20.x inside private VPC subnets)
- **Database:** **Amazon RDS for MySQL 8.0** in private subnets; credentials stored in **AWS Secrets Manager**
- **Private Documents:** KMS-encrypted **Amazon S3** bucket with Block Public Access ON; short-lived **Presigned URLs** (Doctor only)
- **Notifications:** **Amazon SNS** (booking confirmations) + **Amazon EventBridge** (scheduled daily reminders)
- **Monitoring:** **Amazon CloudWatch** structured JSON logs, metric filters, alarms, and operations dashboard
- **Infrastructure as Code:** Complete Terraform definitions in [`infra/terraform/`](infra/terraform/)

---

## Repository Structure

```text
d:\SATHISH\host\
├── frontend\                 # Static SPA (HTML5, Tailwind CSS, Vanilla JS)
│   ├── index.html
│   ├── css\styles.css
│   └── js\ (data.js, cognito.js, auth.js, api.js, app.js)
├── backend\
│   ├── database\             # MySQL schema.sql, seed_data.sql & RDS seeder
│   ├── demo_files\records\   # Sample fictional PDF medical reports for private S3
│   ├── lambda\               # Production AWS Lambda handlers (index.js, db_rds.js, reminder.js)
│   └── src\                  # Zero-dependency local REST API server + SQLite adapter
├── infra\terraform\          # Complete AWS Infrastructure as Code (9 .tf modules)
├── docs\                     # Step 1–10 guides + Final Academic Project Report
├── run_local.js              # Starts local Frontend (port 3000) + Backend (port 5000)
├── deploy_frontend.js        # Syncs frontend assets to S3 & invalidates CloudFront cache
└── test_*.js                 # Automated local, integration, Cognito, S3/SNS & security tests
```

---

## Quick Start (Local Mode — \$0.00 AWS Cost)

1. Start both the local Backend REST API (`http://127.0.0.1:5000`) and Frontend UI (`http://localhost:3000`):
   ```powershell
   node run_local.js
   ```
2. Open **`http://localhost:3000`** in your browser.
3. Run all automated verification suites:
   ```powershell
   node backend/test_api.js
   node test_e2e_integration.js
   node backend/lambda/test_lambda_local.js
   node test_cognito_auth.js
   node test_step8_s3_sns.js
   node test_step9_monitoring_security.js
   ```

---

## Documentation & Step-by-Step Guides

- **Final Deliverables:**
  - [Final Academic Project Report](docs/final_project_report.md) (Abstract, SRS, Use-Case Diagram, AWS Architecture Diagram, ER Diagram, Test Results)
  - [Step 10: Final Deployment, Screenshots, Demo Video Script & Cleanup](docs/step10_final_demo_and_teardown.md)
- **10-Step Implementation Guides:**
  - [Step 1: Requirements, Wireframes & Architecture](docs/step1_requirements_and_architecture.md)
  - [Step 2: Frontend Screens & Navigation](docs/step2_frontend_guide.md)
  - [Step 3: MySQL Schema & Local Backend APIs](docs/step3_backend_api_guide.md)
  - [Step 4: End-to-End Local Integration](docs/step4_local_integration_guide.md)
  - [Step 5: AWS Lambda, API Gateway, RDS & Secrets Manager](docs/step5_aws_deployment_guide.md)
  - [Step 6: Frontend Deployment to S3 + CloudFront](docs/step6_frontend_s3_cloudfront_guide.md)
  - [Step 7: Amazon Cognito Authentication & RBAC](docs/step7_cognito_auth_guide.md)
  - [Step 8: Private S3 Presigned URLs, SNS & EventBridge](docs/step8_s3_sns_eventbridge_guide.md)
  - [Step 9: CloudWatch Monitoring, Security Checks & Testing](docs/step9_monitoring_security_guide.md)
