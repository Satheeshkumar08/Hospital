# Step 8: Private S3 Medical Records & Event-Driven Notifications (SNS + EventBridge)

## 1. Overview & Architecture

In Step 8, we secure patient medical record files in a **private, KMS-encrypted Amazon S3 bucket** (never exposed as public URLs) and build an **event-driven notification workflow** using **Amazon SNS** and **Amazon EventBridge**.

```
   [ Doctor Browser ]
          │
          │ 1. GET /api/records/REC-701/presigned-url (Cognito Doctor JWT)
          ▼
   [ API Gateway + Lambda ] ──► Verifies Role == "Doctor"
          │
          │ 2. Mints 15-min SigV4 Signed URL via @aws-sdk/s3-request-presigner
          ▼
   [ Private S3 Bucket (KMS Encrypted, Block Public Access ON) ]
          ▲
          │ 3. Browser downloads PDF directly via temporary signed URL


   [ Receptionist Books Appointment ] ──► [ Lambda ] ──► [ Amazon SNS Topic ] ──► Email Confirmation
   
   [ Amazon EventBridge Cron (08:00 AM UTC) ] ──► [ Reminder Lambda ] ──► [ Amazon SNS ] ──► Reminders
```

---

## 2. What Was Implemented in Step 8

| Component | File Path | Purpose |
| :--- | :--- | :--- |
| **Terraform S3, KMS, SNS & EventBridge** | [`infra/terraform/storage_notifications.tf`](file:///d:/SATHISH/host/infra/terraform/storage_notifications.tf) | Private S3 bucket, KMS Customer Managed Key, SNS topic + email subscription, EventBridge daily cron rule & IAM policy |
| **Lambda API Updates** | [`backend/lambda/index.js`](file:///d:/SATHISH/host/backend/lambda/index.js) | Real AWS SDK v3 S3 Presigned URLs (`GET` & `PUT`), `POST /api/records`, `PATCH /api/appointments/:id/status`, and SNS publish on confirmation |
| **Reminder Worker Lambda** | [`backend/lambda/reminder.js`](file:///d:/SATHISH/host/backend/lambda/reminder.js) | EventBridge-triggered worker querying `CONFIRMED` appointments and dispatching SNS reminders |
| **Demo Medical PDFs** | [`backend/demo_files/records/`](file:///d:/SATHISH/host/backend/demo_files/records) | Fictional PDF reports uploaded securely to the private S3 bucket |
| **Step 8 Automated Tests** | [`test_step8_s3_sns.js`](file:///d:/SATHISH/host/test_step8_s3_sns.js) | Validates RBAC lock on S3 URLs, presigned GET/PUT URLs, SNS booking event, and EventBridge reminder worker |

---

## 3. Part A: Private S3 Document Storage (Zero Public URLs)

### Why Never Store Public URLs?
Storing a public S3 URL in the database allows anyone who guesses or leaks the link to read patient documents. Instead:
1. **Block Public Access** is enabled on all 4 settings (`block_public_acls`, `block_public_policy`, `ignore_public_acls`, `restrict_public_buckets`).
2. **Server-Side Encryption with AWS KMS** (`aws:kms`) encrypts every PDF file at rest using a Customer Managed Key with automatic key rotation.
3. **Database stores only the private S3 object key** (e.g., `records/p101/2026-11-ecg_resting_scan.pdf`).
4. When an authenticated **Doctor** requests a document (`GET /api/records/:id/presigned-url`), Lambda verifies the Cognito `Doctor` role and signs a short-lived **15-minute (900s) Presigned URL**. Any Receptionist or Administrator receives **`403 Forbidden`**.

### Test Direct S3 Privacy (Required Academic Test Case)
Try opening the raw object URL directly in an incognito browser:
```
https://<YOUR_RECORDS_BUCKET>.s3.amazonaws.com/records/p101/2026-11-ecg_resting_scan.pdf
```
AWS will immediately return **`403 AccessDenied`**, proving the file stays strictly private unless accessed via a doctor's temporary signed URL.

---

## 4. Part B: SNS Confirmation & EventBridge Reminders

### Stage 1: Instant Booking Confirmation (Amazon SNS)
- When a Receptionist books or confirms an appointment (`POST /api/appointments` or `PATCH /api/appointments/:id/status`), Lambda calls `SNSClient.send(PublishCommand)` targeting the `cloudhms-appointment-alerts` topic.
- All subscribed demo emails receive an immediate confirmation notification.

### Stage 2: Scheduled Daily Reminders (Amazon EventBridge)
- An **Amazon EventBridge** rule (`cloudhms-daily-reminders-rule`) fires automatically every day on schedule `cron(0 8 * * ? *)` (08:00 AM UTC).
- It invokes `cloudhms-appointment-reminder-worker` ([`reminder.js`](file:///d:/SATHISH/host/backend/lambda/reminder.js)), which reads upcoming `CONFIRMED` appointments from RDS MySQL and dispatches reminder messages via Amazon SNS (and logs every dispatched reminder to CloudWatch).

---

## 5. Deployment Steps

### Option A: Automated via Terraform
Pass your email address so Amazon SNS sends you a confirmation subscription email:
```powershell
cd d:\SATHISH\host\infra\terraform
terraform apply -var="alert_email=your.email@example.com" -auto-approve
```
> [!IMPORTANT]
> Check your email inbox and click **"Confirm subscription"** on the AWS Notification email, otherwise Amazon SNS will not deliver messages to your address.

### Option B: AWS Management Console (Manual Setup)
1. **Create KMS Key**: Go to **AWS KMS** $\rightarrow$ Create symmetric key (`alias/cloudhms-records-key`).
2. **Create Private S3 Bucket**: Go to **Amazon S3** $\rightarrow$ Create bucket (`cloudhms-records-private-demo`) $\rightarrow$ Keep **Block all public access** ON $\rightarrow$ Default encryption: **SSE-KMS** using your key $\rightarrow$ Upload the `records/` folder from [`backend/demo_files/`](file:///d:/SATHISH/host/backend/demo_files).
3. **Create SNS Topic**: Go to **Amazon SNS** $\rightarrow$ **Topics** $\rightarrow$ Create Standard topic `cloudhms-appointment-alerts` $\rightarrow$ **Create subscription** (Protocol: `Email`, Endpoint: your email) $\rightarrow$ Confirm via email link.
4. **Create Reminder Lambda & EventBridge Rule**:
   - Create Lambda `cloudhms-appointment-reminder-worker` using [`reminder.js`](file:///d:/SATHISH/host/backend/lambda/reminder.js) (`reminder.handler`).
   - Go to **Amazon EventBridge** $\rightarrow$ **Rules** $\rightarrow$ Create rule $\rightarrow$ **Schedule** (`cron(0 8 * * ? *)`) $\rightarrow$ Target: your reminder Lambda function.

---

## 6. Local Verification Results

Run the Step 8 verification suite locally:
```powershell
node test_step8_s3_sns.js
```

To test the reminder worker manually in AWS Console:
1. Open **AWS Lambda Console** $\rightarrow$ `cloudhms-appointment-reminder-worker`.
2. Click the **Test** tab $\rightarrow$ Use event template `Amazon EventBridge` (or `{}` empty JSON) $\rightarrow$ Click **Test**.
3. Check the execution result and your email inbox!

---

## 7. Cost Guardrails
> [!TIP]
> - **Amazon S3**: Demo PDFs are ~2 KB total (well inside the 5 GB Free Tier).
> - **Amazon SNS**: First 1,000 email notifications/month are **permanently free**.
> - **Amazon EventBridge**: Scheduled rules & custom events to Lambda are included in the Free Tier (millions of invocations free/month).
> - **AWS KMS**: Customer Managed Keys cost **\$1.00/month** per key (prorated hourly) while active; if you want \$0.00 cost during long idle periods, use `SSE-S3` (`AES256`) or destroy resources with `terraform destroy` right after your demo!
