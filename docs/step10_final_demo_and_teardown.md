# Step 10: Final Deployment Checklist, Demo Script, Screenshots & AWS Teardown

## 1. Pre-Demo Deployment Checklist (AWS Cloud Mode)

Before recording your demo video or presenting to examiners, verify every cloud step is in place:

1. **AWS Budget Guardrail Active:** Confirm your **\$5.00/month** AWS Budget alert is enabled in Billing Console (or deployed via `alert_email` in Terraform).
2. **Attach IAM Permissions (if deploying with the `hospital` IAM user):** Ensure the IAM user has deployment permissions (`AdministratorAccess` for academic sandbox or scoped RDS/Lambda/API Gateway/S3/CloudFront/Cognito/SNS/EventBridge/CloudWatch/KMS/SecretsManager policies).
3. **Build Lambda Package:**
   ```powershell
   node backend/lambda/build_zip.js
   ```
4. **Deploy Infrastructure with Terraform:**
   ```powershell
   cd d:\SATHISH\host\infra\terraform
   terraform init
   terraform apply -var="alert_email=your.email@example.com" -auto-approve
   ```
5. **Confirm SNS Email Subscription:** Open your inbox and click **"Confirm subscription"** on the AWS Notification email.
6. **Initialize Amazon RDS MySQL Schema:** Run [`backend/database/schema.sql`](file:///d:/SATHISH/host/backend/database/schema.sql) and [`backend/database/seed_data.sql`](file:///d:/SATHISH/host/backend/database/seed_data.sql) via AWS CloudShell inside the VPC or [`backend/database/seed_rds.js`](file:///d:/SATHISH/host/backend/database/seed_rds.js).
7. **Point Frontend to API Gateway & Cognito Outputs:**
   - Update `baseUrl` in [`frontend/js/api.js`](file:///d:/SATHISH/host/frontend/js/api.js) to your Terraform `api_gateway_invoke_url` + `/api`.
   - Pass `cognito_user_pool_id` and `cognito_web_client_id` to `CognitoService.init(...)` if testing live Cognito login.
   - Re-sync frontend to S3 and invalidate CloudFront:
     ```powershell
     node deploy_frontend.js <frontend_s3_bucket> <cloudfront_distribution_id>
     ```

---

## 2. Final Demo Video Script (Step-by-Step Flow)

Follow this exact sequence (3–5 minutes total) for your live presentation or screen recording:

1. **Introduction & Architecture (20s):**
   - Show the **CloudFront HTTPS URL** (`https://xxxx.cloudfront.net`) in the browser and point out the Academic Demo banner.
2. **Sign In as Receptionist (20s):**
   - Open **Sign In / Accounts** (or Role Switcher) $\rightarrow$ Select **Sarah Jenkins (Receptionist)**.
   - Show the role banner updating to `Cognito-Receptionists`.
3. **Register a New Patient (30s):**
   - Open **Patients** tab $\rightarrow$ Register `Olivia Harper (Demo)`, DOB `1993-08-22`, Phone `+1 555-0188`, Notes `Seasonal allergy`.
   - Click **Save Patient Profile** $\rightarrow$ Show the new ID (`P105`) appearing in the directory.
4. **Select Doctor & Book Appointment (40s):**
   - Open **Appointments** tab $\rightarrow$ Select Patient `P105`, Doctor `Dr. Sarah Connor, MD (Cardiology)`, Date `2026-12-20`, Slot `10:00 - 10:30 AM`.
   - Show the green **Slot Available** indicator $\rightarrow$ Click **Confirm Booking & Notify**.
   - Highlight the confirmation toast and the **AWS SNS alert** notification (and show the confirmation email if on live AWS).
5. **Prove Double-Booking Prevention (20s):**
   - Keep the same Doctor, Date, and Slot (`10:00 - 10:30 AM`), choose another patient (`P101`), and show the red **`Duplicate Slot Conflict!`** block (and `409 Conflict` in the API response).
6. **View Appointment on Dashboard (15s):**
   - Click **Dashboard** $\rightarrow$ Show updated **Total Patients**, **Today's Appointments**, and the new booking row.
7. **Sign In as Doctor & Show Role Restrictions (45s):**
   - Switch to **Receptionist** first and click **Medical Records** $\rightarrow$ Show the **`403 Forbidden: Doctor Privilege Required`** security screen.
   - Also click **Doctors** tab as Receptionist $\rightarrow$ Show that the **Add New Doctor** form is locked (Admin only).
   - Switch role to **Doctor** (`Dr. Sarah Connor, MD`) $\rightarrow$ Open **Medical Records** $\rightarrow$ Show the table unlocks!
8. **Show Private S3 Document Workflow (30s):**
   - Click **Inspect S3 URL** on `REC-701` $\rightarrow$ Explain that the PDF is stored in a **private, KMS-encrypted S3 bucket** (`Block Public Access: ON`) and accessed only via a **15-minute (900s) SigV4 Presigned URL**.
   - *(Optional live proof)* Show that pasting the raw `s3.amazonaws.com` object URL without the signature returns `403 Access Denied`.
9. **Show CloudWatch Logs & Forced Error Trace (30s):**
   - Trigger the Admin-only `/api/debug/force-error` endpoint (or run `node test_step9_monitoring_security.js` locally) $\rightarrow$ Open **Amazon CloudWatch $\rightarrow$ Log groups $\rightarrow$ `/aws/lambda/cloudhms-backend-api`** and show the structured JSON `INFO` and `ERROR` log entries + `cloudhms-backend-structured-error-alarm`.

---

## 3. Recommended Screenshots for Project Report

Capture and label these 10 screenshots for your final submission document:
1. **CloudHMS Dashboard** showing KPI cards and schedule table.
2. **Patient Registration** screen after adding a fictional patient.
3. **Doctor Roster** showing Admin-only lock as Receptionist vs unlocked as Administrator.
4. **Appointment Booking** showing green slot available + SNS confirmation toast.
5. **Double-Booking Conflict** screen showing the red conflict warning / `409 Conflict`.
6. **Medical Records 403 Forbidden** screen when accessed by Receptionist.
7. **Doctor Medical Records & S3 Presigned URL Inspector** modal.
8. **AWS Console — RDS MySQL & Secrets Manager** showing `Publicly accessible: No` and secret entry.
9. **AWS Console — S3 Bucket Permissions & CloudFront Distribution** showing `Block all public access: On` and OAC.
10. **AWS Console — CloudWatch Log Group / Logs Insights** showing structured JSON logs and forced `ERROR` trace.

---

## 4. Post-Demo Cleanup & Resource Teardown (CRITICAL FOR \$0.00 COST)

> [!CAUTION]
> **Do not leave Amazon RDS or AWS KMS keys running indefinitely after your project evaluation!**

### Option A: Automated Teardown (Terraform)
```powershell
cd d:\SATHISH\host\infra\terraform
terraform destroy -auto-approve
```
Verify in the terminal that **0 resources remain**.

### Option B: Manual AWS Console Teardown Checklist
Delete resources in this order to avoid dependency errors:
1. **Amazon CloudFront:** Disable distribution $\rightarrow$ Wait until status is *Deployed* $\rightarrow$ Delete distribution.
2. **Amazon S3:** Empty both buckets (`cloudhms-frontend-*` and `cloudhms-records-*`) $\rightarrow$ Delete both buckets.
3. **Amazon API Gateway:** Delete `cloudhms-api-gateway`.
4. **AWS Lambda:** Delete `cloudhms-backend-api` and `cloudhms-appointment-reminder-worker`.
5. **Amazon EventBridge:** Delete rule `cloudhms-daily-reminders-rule`.
6. **Amazon SNS:** Delete topic `cloudhms-appointment-alerts` and subscriptions.
7. **Amazon Cognito:** Delete user pool `cloudhms-user-pool`.
8. **Amazon RDS:** Select `cloudhms-mysql-db` $\rightarrow$ **Delete** (uncheck *Create final snapshot*, check *Acknowledge*).
9. **AWS Secrets Manager:** Delete secret `cloudhms/rds/mysql-*`.
10. **Amazon VPC:** Delete custom VPC `cloudhms-vpc` (once RDS ENIs finish deleting).
11. **Amazon CloudWatch:** Delete log groups (`/aws/lambda/cloudhms-*`), alarms, and dashboard.
12. **AWS KMS:** Schedule deletion (7-day minimum window) for `alias/cloudhms-records-key`.
13. **IAM Security Cleanup:** Go to **IAM $\rightarrow$ Users $\rightarrow$ `hospital` $\rightarrow$ Security credentials** and **Delete** the access key you generated for deployment.
