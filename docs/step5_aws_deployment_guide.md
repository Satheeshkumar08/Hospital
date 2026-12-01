# Step 5: AWS Cloud Deployment Guide (Lambda + API Gateway + RDS + Secrets Manager)

## 1. Overview & Cloud Architecture

In Step 5, we transition the local backend into an enterprise-grade serverless architecture on Amazon Web Services (AWS).

```
   [ Client Web Browser ]
             │
             │ HTTPS (REST API Requests + Bearer Token)
             ▼
   [ Amazon API Gateway ]  (HTTP API v2, CORS Enabled, Auto-Deploy Stage)
             │
             │ AWS_PROXY Integration
             ▼
   [ AWS Lambda Backend ]  (Node.js 20.x, VPC Private Subnet Placement)
             │
             ├──► 1. AWS Secrets Manager (Fetches DB Credentials Encrypted via KMS)
             │
             └──► 2. Amazon RDS for MySQL (db.t3.micro in Private Database Subnet)
```

---

## 2. Directory Structure of AWS Artifacts

```
infra/terraform/
├── main.tf             # Terraform & AWS provider setup
├── variables.tf        # AWS region, database name, master credentials
├── vpc.tf              # Isolated VPC, 2 public + 2 private subnets, security groups
├── rds.tf              # Amazon RDS MySQL (db.t3.micro, KMS encrypted, private)
├── secrets.tf          # AWS Secrets Manager storing connection parameters
├── iam.tf              # Least privilege IAM role (VPC execution + Secrets read)
├── lambda.tf           # AWS Lambda function placed in private subnets
├── api_gateway.tf      # HTTP API Gateway with CORS & $default route
└── outputs.tf          # Live API invoke URL & RDS identifiers

backend/lambda/
├── index.js            # Lambda entry point handling API Gateway proxy events
├── db_rds.js           # MySQL connection pool + Secrets Manager SDK retrieval
└── package.json        # Dependencies (mysql2)

test_cloud_api.js       # Automated cloud test runner for deployed API Gateway
```

---

## 3. Defense-in-Depth Security Model

### 1. Zero Hardcoded Credentials (AWS Secrets Manager)
Database passwords are **never** committed to Git or stored in plain text environment variables. 
- At cold start, the Lambda function invokes the AWS Secrets Manager API (`@aws-sdk/client-secrets-manager`).
- The decrypted JSON credentials (`host`, `port`, `username`, `password`, `dbname`) are cached in Lambda memory across warm invocations.

### 2. Network Isolation (Private Database Subnet)
- The RDS instance has **`publicly_accessible = false`** and is deployed across private subnets.
- The RDS Security Group strictly accepts inbound traffic on port 3306 **only from the Lambda Security Group (`aws_security_group.lambda_sg.id`)**.
- No external internet traffic can reach the database directly.

### 3. Least Privilege IAM Execution Role
The Lambda function is granted only:
- `AWSLambdaVPCAccessExecutionRole`: Permits creating Elastic Network Interfaces (ENIs) inside the private VPC.
- `secretsmanager:GetSecretValue`: Scoped strictly to the specific CloudHMS secret ARN.
- CloudWatch logs: `logs:CreateLogGroup`, `logs:PutLogEvents`.

---

## 4. Deployment Method A: Infrastructure as Code (Terraform)

### Prerequisites:
1. Configure your AWS credentials using the AWS CLI:
   ```powershell
   aws configure
   ```
   *(Enter your AWS Access Key ID, Secret Access Key, and Default Region: `us-east-1`)*
2. Ensure you have installed [Terraform](https://developer.hashicorp.com/terraform/install).

### Deployment Steps:
1. Navigate to the Terraform directory:
   ```powershell
   cd d:\SATHISH\host\infra\terraform
   ```
2. Initialize the AWS provider plugins:
   ```powershell
   terraform init
   ```
3. Preview the infrastructure plan:
   ```powershell
   terraform plan
   ```
4. Deploy the infrastructure to AWS:
   ```powershell
   terraform apply -auto-approve
   ```
5. Note the outputs upon completion:
   - `api_gateway_invoke_url`: e.g. `https://xyz123.execute-api.us-east-1.amazonaws.com/`
   - `rds_endpoint`: e.g. `cloudhms-mysql-db.c123.us-east-1.rds.amazonaws.com`
   - `secrets_manager_secret_name`: `cloudhms/rds/mysql-...`

---

## 5. Deployment Method B: AWS Management Console (Step-by-Step)

If you prefer deploying via the AWS Console (for academic demonstration), follow these steps:

### Step 1: Create the VPC & Subnets
1. Open the **Amazon VPC Console** $\rightarrow$ Click **Create VPC**.
2. Select **VPC and more**:
   - Name tag: `cloudhms-vpc`
   - IPv4 CIDR block: `10.0.0.0/16`
   - Number of Availability Zones: `2`
   - Number of public subnets: `2`
   - Number of private subnets: `2`
   - NAT gateways: `None` (or 1 if Lambda needs public internet)
3. Click **Create VPC**.

### Step 2: Create Amazon RDS for MySQL
1. Open the **Amazon RDS Console** $\rightarrow$ Click **Subnet groups** $\rightarrow$ **Create DB Subnet Group**:
   - Name: `cloudhms-rds-subnet-group`
   - VPC: `cloudhms-vpc`
   - Select the 2 private subnets.
2. Click **Databases** $\rightarrow$ **Create database**:
   - Choose a database creation method: **Standard create**
   - Engine type: **MySQL** (Version 8.0)
   - Templates: **Free tier**
   - DB instance identifier: `cloudhms-mysql-db`
   - Master username: `cloudhms_admin`
   - Master password: `DemoPassword2026#Secure`
   - DB instance class: **db.t3.micro**
   - Storage: 20 GB gp2
   - Connectivity: Select `cloudhms-vpc`, DB subnet group `cloudhms-rds-subnet-group`, **Public access: No**.
   - Create a new security group: `cloudhms-rds-sg` allowing TCP 3306 from Lambda.
   - Initial database name: `cloudhms_db`
3. Click **Create database**.

### Step 3: Store Credentials in AWS Secrets Manager
1. Open **AWS Secrets Manager** $\rightarrow$ Click **Store a new secret**.
2. Select **Credentials for Amazon RDS database**:
   - Username: `cloudhms_admin`
   - Password: `DemoPassword2026#Secure`
   - Encryption key: `aws/secretsmanager`
   - Select database: `cloudhms-mysql-db`
3. Secret name: `cloudhms/rds/mysql`.
4. Click **Next** through default settings and click **Store**.

### Step 4: Create Lambda Function
1. Open **AWS Lambda Console** $\rightarrow$ **Create function**:
   - Function name: `cloudhms-backend-api`
   - Runtime: **Node.js 20.x**
   - Architecture: `x86_64`
2. Under **Advanced settings**:
   - Enable **VPC**: Select `cloudhms-vpc`, the private subnets, and `cloudhms-lambda-sg`.
3. Click **Create function**.
4. In the **Configuration** $\rightarrow$ **Permissions** tab:
   - Click the execution role link $\rightarrow$ Attach `secretsmanager:GetSecretValue` permission for your secret.
5. In **Environment variables**:
   - Set `DB_SECRET_NAME` to `cloudhms/rds/mysql`.
6. Package and upload [`backend/lambda/`](file:///d:/SATHISH/host/backend/lambda) as a zip file.

### Step 5: Create Amazon API Gateway
1. Open **Amazon API Gateway Console** $\rightarrow$ Click **Create API**.
2. Under **HTTP API**, click **Build**:
   - API name: `cloudhms-api-gateway`
3. Click **Add integration**:
   - Select **Lambda** $\rightarrow$ Choose `cloudhms-backend-api`.
4. Configure routes:
   - Resource path: `ANY /{proxy+}` and `ANY /`
5. Enable **CORS**:
   - Access-Control-Allow-Origin: `*`
   - Access-Control-Allow-Methods: `GET, POST, PATCH, OPTIONS`
6. Click **Deploy**. Note the generated **Invoke URL**.

---

## 6. Initializing MySQL Schema on RDS

Once RDS is running, execute the schema script ([`backend/database/schema.sql`](file:///d:/SATHISH/host/backend/database/schema.sql)) and seed data ([`backend/database/seed_data.sql`](file:///d:/SATHISH/host/backend/database/seed_data.sql)):
- **Option 1 (AWS CloudShell inside VPC)**: Open AWS CloudShell in your VPC and run:
  ```bash
  mysql -h <RDS_ENDPOINT> -u cloudhms_admin -p cloudhms_db < schema.sql
  mysql -h <RDS_ENDPOINT> -u cloudhms_admin -p cloudhms_db < seed_data.sql
  ```
- **Option 2 (Lambda one-time seed invocation)**: Call the Lambda function with payload `{"action": "init_schema"}`.

---

## 7. Verifying the Cloud Deployment

Run the automated verification script pointing to your live API Gateway invoke URL:
```powershell
node test_cloud_api.js https://<YOUR_API_GATEWAY_URL>
```

Expected output:
```
================================================================
 CloudHMS Cloud API Test: Amazon API Gateway & AWS Lambda
 Target Endpoint: https://xyz123.execute-api.us-east-1.amazonaws.com
================================================================
  ✅ [PASS] 1. API Gateway -> Lambda health check returns 200 UP
  ✅ [PASS] 2. Protected route without role header returns 401 Unauthorized
  ✅ [PASS] 3. Receptionist registers patient via Lambda + RDS MySQL
  ✅ [PASS] 4. Double-booking slot detects collision and returns 409 Conflict
  ✅ [PASS] 5. Medical records endpoint forbids Receptionist with 403
================================================================
 Cloud Test Results: 5 Passed, 0 Failed
================================================================
```

---

## 8. Updating the Frontend for Cloud Mode

Once your API Gateway is live:
1. Open [`frontend/js/api.js`](file:///d:/SATHISH/host/frontend/js/api.js).
2. Update `baseUrl`:
   ```javascript
   // Change from localhost to your Amazon API Gateway Invoke URL:
   baseUrl: 'https://<YOUR_API_ID>.execute-api.us-east-1.amazonaws.com/api',
   ```
3. Refresh the web application: the top badge will display 🟢 **`API: Live (AWS Cloud)`**!

---

## 9. Cost Optimization & Teardown Reminders

> [!WARNING]
> **Free Tier Guardrails**:
> - RDS `db.t3.micro` is Free Tier eligible for 750 hours/month for 12 months.
> - When not actively demonstrating your project, you can **Stop** the database in the RDS Console to prevent any potential overages.
> - When your academic evaluation is completely finished, run:
>   ```powershell
>   terraform destroy -auto-approve
>   ```
>   This deletes all VPC, RDS, Lambda, and Secrets Manager resources to guarantee **$0.00 ongoing charges**.
