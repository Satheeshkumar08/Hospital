# Step 7: Amazon Cognito Authentication & Role-Based Access Control (RBAC)

## 1. Overview & Authentication Architecture

In Step 7, we implement production-grade user authentication and Role-Based Access Control (RBAC) using **Amazon Cognito User Pools** and **Amazon API Gateway JWT Authorizers**.

```
  [ Web Browser SPA ]
         │
         │ 1. User Enters Credentials (Email & Password)
         ├──► [ Amazon Cognito User Pool ] (InitiateAuth: USER_PASSWORD_AUTH)
         │           │
         │ 2. Issues Cryptographic JWT Tokens (IdToken with "cognito:groups" claims)
         ◄───────────┘
         │
         │ 3. API Call: GET /api/records
         │    Header: Authorization: Bearer <IdToken>
         ▼
  [ Amazon API Gateway ]
         │
         │ 4. Cryptographic Signature Validation via Cognito JWKS (Key Set)
         │    Checks Expiration, Issuer & Audience
         ▼
  [ AWS Lambda Backend ]
         │
         │ 5. Reads Claims: event.requestContext.authorizer.jwt.claims["cognito:groups"]
         │    - "Administrator" ──► Manage Doctors & Staff Roster
         │    - "Receptionist"  ──► Register Patients & Book Consultations
         │    - "Doctor"        ──► Inspect Assigned Appointments & HIPAA S3 Records
         ▼
  [ Amazon RDS MySQL & Private S3 Bucket ]
```

---

## 2. Security Defense: Why Role Checks Belong in the Backend

A common flaw in student projects is checking user roles **only in the frontend** (e.g. `if (role === 'Doctor') showRecordsButton()`). 

In an academic examination or security audit, examiners will challenge:
> *"What happens if a malicious user uses Postman or curl to call `GET /api/records` directly, bypassing your hidden buttons?"*

In our architecture:
1. **API Gateway Cryptographic Authorizer**: Rejects any request missing a valid, unexpired JWT signature from Amazon Cognito with **`401 Unauthorized`**.
2. **Lambda Verified Claims Extraction**: AWS Lambda does **not** rely on client-supplied headers. It reads the cryptographically verified claims directly from:
   ```javascript
   const claims = event.requestContext.authorizer.jwt.claims;
   const groups = claims['cognito:groups']; // e.g. ["Doctor"]
   ```
3. If a Receptionist presents a valid token to `GET /api/records`, the backend strictly rejects the request with **`403 Forbidden`**.

---

## 3. The Three Cognito User Groups (RBAC Matrix)

| Cognito Group | Description | Permitted Endpoints | Blocked Endpoints (403 Forbidden) |
| :--- | :--- | :--- | :--- |
| **`Administrator`** | IT & Hospital Clinical Operations | `GET/POST /api/doctors`, `PATCH /api/doctors/:id/status`, `GET /api/patients` | `GET /api/records` (HIPAA Restricted) |
| **`Receptionist`** | Frontdesk Patient Intake & Scheduling | `POST /api/patients`, `POST /api/appointments`, `PATCH /api/appointments/:id/status` | `POST /api/doctors` (Admin Only), `GET /api/records` |
| **`Doctor`** | Medical Staff & Attending Physicians | `GET /api/appointments` (Assigned only), `GET /api/records`, `GET /api/records/:id/presigned-url` | `POST /api/doctors`, `POST /api/patients` |

---

## 4. Academic Demo Accounts (Pre-configured)

| Role | Username / Email | Password | Assigned Cognito Group |
| :--- | :--- | :--- | :--- |
| **Administrator** | `admin@stjude.demo` | `DemoAdmin2026#Pass` | `Administrator` |
| **Receptionist** | `reception@stjude.demo` | `DemoRecep2026#Pass` | `Receptionist` |
| **Doctor** | `sconnor@stjude.demo` | `DemoDoc2026#Pass` | `Doctor` |

---

## 5. Deployment Method A: Infrastructure as Code (Terraform)

All Cognito resources are defined in [`infra/terraform/cognito.tf`](file:///d:/SATHISH/host/infra/terraform/cognito.tf).

### Deploying via Terraform:
```powershell
cd d:\SATHISH\host\infra\terraform
terraform apply -auto-approve
```

Terraform automatically provisions:
1. The **Cognito User Pool** (`cloudhms-user-pool`).
2. The **Public Web Client** (`cloudhms-web-client`) with `USER_PASSWORD_AUTH` and no client secret.
3. The 3 **Cognito Groups** (`Administrator`, `Receptionist`, `Doctor`).
4. The 3 **Demo Seed Users** with verified email addresses and pre-set passwords.
5. The **API Gateway JWT Authorizer** linked to the User Pool issuer endpoint.

Outputs:
```
cognito_user_pool_id = "us-east-1_Abc123Xyz"
cognito_web_client_id = "1a2b3c4d5e6f7g8h9i0j"
cognito_issuer_url = "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_Abc123Xyz"
```

---

## 6. Deployment Method B: AWS Management Console (Click-by-Click)

### Step 1: Create Cognito User Pool
1. Open the **Amazon Cognito Console** $\rightarrow$ Click **Create user pool**.
2. **Configure sign-in experience**:
   - Cognito user pool sign-in options: Check **Email**.
3. **Configure security requirements**:
   - Password policy: Minimum length **8**, check **Lowercase**, **Uppercase**, **Numbers**.
   - Multi-factor authentication (MFA): Select **No MFA** *(for academic demo)*.
4. **Configure sign-up experience**:
   - Self-service sign-up: Enable or disable as preferred.
   - Required attributes: `email`, `name`.
5. **Configure message delivery**:
   - Email provider: Select **Send email with Cognito** (Trial/Free).
6. **Integrate your app**:
   - User pool name: `cloudhms-user-pool`.
   - App client name: `cloudhms-web-client`.
   - Client secret: Select **Don't generate a client secret** *(Required for browser SPAs!)*.
7. Click **Create user pool**.

### Step 2: Create User Groups
1. In your user pool, click the **Groups** tab $\rightarrow$ Click **Create group**:
   - Create group: `Administrator` (Precedence: 1).
   - Create group: `Receptionist` (Precedence: 2).
   - Create group: `Doctor` (Precedence: 3).

### Step 3: Create Demo Users
1. Click the **Users** tab $\rightarrow$ Click **Create user**:
   - Email: `admin@stjude.demo` $\rightarrow$ Set password: `DemoAdmin2026#Pass` $\rightarrow$ Mark email as verified.
   - Click user `admin@stjude.demo` $\rightarrow$ Click **Add user to group** $\rightarrow$ Select `Administrator`.
2. Repeat for:
   - `reception@stjude.demo` $\rightarrow$ Add to `Receptionist` group.
   - `sconnor@stjude.demo` $\rightarrow$ Add to `Doctor` group.

### Step 4: Attach JWT Authorizer to API Gateway
1. Open **Amazon API Gateway Console** $\rightarrow$ Select `cloudhms-api-gateway`.
2. In the left menu, click **Authorization** $\rightarrow$ Click **Manage authorizers** $\rightarrow$ **Create**.
3. Authorizer type: **JWT**:
   - Name: `cloudhms-cognito-authorizer`
   - Identity source: `$request.header.Authorization`
   - Issuer URL: `https://cognito-idp.us-east-1.amazonaws.com/<YOUR_USER_POOL_ID>`
   - Audience: `<YOUR_APP_CLIENT_ID>`
4. Click **Create**.
5. Under **Routes**, attach this authorizer to your API routes.

---

## 7. Automated Test Verification

Run the automated test runner in [`test_cognito_auth.js`](file:///d:/SATHISH/host/test_cognito_auth.js):

```powershell
node test_cognito_auth.js
```

**Output:**
```
================================================================
 Amazon Cognito User Pool & JWT Authorizer Test Suite
================================================================
  ✅ [PASS] 1. Receptionist JWT: Registers patient via verified "Receptionist" group claim
  ✅ [PASS] 2. Receptionist JWT: Blocked with 403 Forbidden when calling Admin-only /api/doctors
  ✅ [PASS] 3. Administrator JWT: Permitted to register new Doctor on roster
  ✅ [PASS] 4. Receptionist JWT: Blocked with 403 from inspecting HIPAA S3 records
  ✅ [PASS] 5. Doctor JWT: Successfully retrieves private S3 records with "Doctor" group claim
================================================================
 Cognito Auth Test Summary: 5 Passed, 0 Failed
================================================================
```

---

## 8. Cost & Free Tier Guardrails
> [!TIP]
> **Amazon Cognito Free Tier**:
> - The first **50,000 Monthly Active Users (MAUs)** are **permanently free**!
> - Our academic prototype uses 3 demo accounts, so this service generates **\$0.00 charges**.
