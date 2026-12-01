# Step 9: CloudWatch Monitoring, Security Checks & Full Test Suite

## 1. Overview
In Step 9, we add **observability, alerting, cost guardrails, and security verification** across the Cloud-Based Hospital Management System:
1. **Structured JSON CloudWatch Logs** in AWS Lambda (`timestamp`, `level`, `action`, `requestId`, `role`).
2. **CloudWatch Metric Filters & Alarms** that fire on Lambda errors, API Gateway 5XX errors, and structured `ERROR` log events.
3. **CloudWatch Operations Dashboard** visualizing Lambda invocations/errors, API Gateway 4XX/5XX, and RDS CPU utilization.
4. **Automated \$5.00/month AWS Budget Alert** in Terraform.
5. **Forced Backend Error Endpoint** (`GET /api/debug/force-error`, Administrator-only) for live CloudWatch error demonstration.
6. **Automated Security Audit & 9-Case Functional Test Suite** ([`test_step9_monitoring_security.js`](file:///d:/SATHISH/host/test_step9_monitoring_security.js)).

---

## 2. CloudWatch Monitoring & Alerting Architecture

```
  [ AWS Lambda (cloudhms-backend-api) ]
          │
          │ Writes single-line JSON logs (INFO / WARN / ERROR)
          ▼
  [ CloudWatch Log Group: /aws/lambda/cloudhms-backend-api ] (14-day retention)
          │
          ├──► [ Log Metric Filter ] ({ $.level = "ERROR" } -> BackendStructuredErrors)
          │           │
          │           ▼
          └──► [ CloudWatch Metric Alarms ] ──► [ Amazon SNS Topic ] ──► Email Alert
```

### Useful CloudWatch Logs Insights Queries (For Live Demo)
Open **Amazon CloudWatch $\rightarrow$ Logs Insights**, select `/aws/lambda/cloudhms-backend-api`, and run:

1. **View All Recent Errors**:
   ```sql
   fields @timestamp, action, role, errorMessage, requestId
   | filter level = "ERROR"
   | sort @timestamp desc
   | limit 20
   ```
2. **Audit Role Usage & Requests**:
   ```sql
   fields @timestamp, method, path, role, action
   | sort @timestamp desc
   | limit 50
   ```

---

## 3. How to Trigger & Show the Forced Error in CloudWatch (Demo Step)

1. Sign in as **Administrator** (`admin@stjude.demo`) or pass an Administrator JWT token.
2. Call:
   ```
   GET https://<YOUR_API_GATEWAY_URL>/api/debug/force-error
   ```
   *(Locally: `curl -H "x-user-role: Administrator" http://127.0.0.1:5000/api/debug/force-error`)*
3. The API returns **`HTTP 500 Internal Server Error`** and emits a structured JSON log:
   ```json
   {
     "timestamp": "2026-12-01T05:45:00.000Z",
     "level": "ERROR",
     "service": "cloudhms-backend-api",
     "action": "UNHANDLED_BACKEND_EXCEPTION",
     "role": "Administrator",
     "statusCode": 500,
     "errorMessage": "Simulated CloudWatch Backend Fault: Forced diagnostic error triggered by Administrator."
   }
   ```
4. Within ~1 minute, the **`cloudhms-backend-structured-error-alarm`** transitions to `IN ALARM` and sends an email alert via SNS!

---

## 4. Security Verification Checklist

| Security Control | Implementation | Verification |
| :--- | :--- | :--- |
| **No Hardcoded Secrets** | RDS credentials retrieved from AWS Secrets Manager ([`db_rds.js`](file:///d:/SATHISH/host/backend/lambda/db_rds.js)) | Verified by static audit scan |
| **Database Network Isolation** | RDS `publicly_accessible = false`, inside Private Subnets; SG allows port `3306` only from Lambda SG | Verified in [`rds.tf`](file:///d:/SATHISH/host/infra/terraform/rds.tf) & [`vpc.tf`](file:///d:/SATHISH/host/infra/terraform/vpc.tf) |
| **Private Medical Records** | S3 bucket blocks all public access; KMS encryption at rest; short-lived 15-min presigned URLs | Verified in [`storage_notifications.tf`](file:///d:/SATHISH/host/infra/terraform/storage_notifications.tf) |
| **Backend RBAC Enforcement** | Roles checked in Lambda from verified Cognito `cognito:groups` JWT claims | Verified in [`index.js`](file:///d:/SATHISH/host/backend/lambda/index.js) |
| **HTTPS Everywhere** | CloudFront redirects HTTP $\rightarrow$ HTTPS; API Gateway & Cognito enforce TLS | Verified in [`frontend_s3_cloudfront.tf`](file:///d:/SATHISH/host/infra/terraform/frontend_s3_cloudfront.tf) |

---

## 5. Complete Test Cases Matrix (All 9 Required Cases)

Run the master verification suite:
```powershell
node test_step9_monitoring_security.js
```

| Test ID | Scenario | Expected Result |
| :--- | :--- | :--- |
| **TC-1** | Register patient (Receptionist) | `201 Created`, patient saved with ID |
| **TC-2** | Add doctor (Administrator) | `201 Created`, doctor added to roster |
| **TC-3** | Book available slot (Receptionist) | `201 Created`, status `CONFIRMED` + SNS event |
| **TC-4** | Block duplicate slot (same doctor + date + slot) | `409 Conflict`, double-booking prevented |
| **TC-5** | Protected API without sign-in | `401 Unauthorized`, patient data hidden |
| **TC-6** | Receptionist attempts Admin-only `POST /api/doctors` | `403 Forbidden`, blocked by backend RBAC |
| **TC-7** | Uploaded record stays private | `403 Forbidden` for Receptionist; 15-min signed URL for Doctor |
| **TC-8** | Reminder test executes | EventBridge worker logs & dispatches SNS reminders |
| **TC-9** | Forced backend error | `500` returned + structured `ERROR` JSON emitted for CloudWatch |

---

## 6. Cost Guardrails
- **CloudWatch Log Retention**: Set to **14 days** so old logs expire automatically without growing indefinitely.
- **AWS Free Tier**: CloudWatch includes 5 GB of log ingestion, 10 custom metrics, 10 alarms, and 3 dashboards per month for free.
- **AWS Budget**: [`monitoring_cloudwatch.tf`](file:///d:/SATHISH/host/infra/terraform/monitoring_cloudwatch.tf) creates a **\$5.00/month** budget alert (if `alert_email` is provided) warning at 80% and 100%.
