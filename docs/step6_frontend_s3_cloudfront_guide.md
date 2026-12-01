# Step 6: Frontend Deployment to Amazon S3 + Amazon CloudFront

## 1. Overview & Architecture

In Step 6, we deploy the frontend Single-Page Application (SPA) to **Amazon S3** and distribute it globally via **Amazon CloudFront** Content Delivery Network (CDN) using **Origin Access Control (OAC)**.

```
   [ Worldwide Client Web Browsers ]
                 │
                 │ HTTPS (TLS 1.3 / Low Latency / Global Edge Caching)
                 ▼
   [ Amazon CloudFront CDN ]  (Redirects HTTP -> HTTPS, Cache Policy, Custom Error 404->200)
                 │
                 │ Authenticated AWS SigV4 Requests (Origin Access Control)
                 ▼
   [ Private Amazon S3 Bucket ]  (Block Public Access: ON, Encrypted at Rest)
   └── index.html, css/styles.css, js/data.js, js/auth.js, js/api.js, js/app.js
```

---

## 2. Why Origin Access Control (OAC) Instead of Public S3 Hosting?

Traditional tutorials often suggest enabling "S3 Static Website Hosting" and disabling "Block Public Access", making the entire S3 bucket publicly readable to anyone on the internet over plain HTTP. 

For an enterprise-grade academic project, we use the **Modern AWS Security Standard (OAC)**:
1. **Zero Public S3 Bucket Exposure**: All 4 "Block Public Access" checkboxes remain **ON**. If someone tries to browse the S3 URL directly (`http://bucket.s3.amazonaws.com/index.html`), AWS responds with `403 Access Denied`.
2. **Encrypted HTTPS Delivery**: CloudFront provides an automatic SSL/TLS certificate (`*.cloudfront.net`) with forced redirection from HTTP to HTTPS.
3. **Global Edge Caching**: CloudFront caches HTML, CSS, and JS across hundreds of edge locations, reducing load times to milliseconds worldwide.
4. **SPA Client-Side Routing**: Configured custom error response: if a path is requested, CloudFront responds with `/index.html` (HTTP 200) so the client JavaScript router handles the view cleanly without broken page errors.

---

## 3. Deployment Method A: Infrastructure as Code (Terraform)

All Terraform configurations are provided in [`infra/terraform/frontend_s3_cloudfront.tf`](file:///d:/SATHISH/host/infra/terraform/frontend_s3_cloudfront.tf).

### 1. Apply Infrastructure
```powershell
cd d:\SATHISH\host\infra\terraform
terraform apply -auto-approve
```

### 2. What Terraform Provisions Automatically:
- Creates the private S3 bucket `cloudhms-frontend-demo-xxxx`.
- Enables AES-256 server-side encryption.
- Enforces strict S3 Block Public Access.
- Uploads all frontend files (`index.html`, `styles.css`, `data.js`, `auth.js`, `api.js`, `app.js`) with correct MIME types (`text/html`, `text/css`, `application/javascript`).
- Creates CloudFront Origin Access Control (OAC).
- Provisions the CloudFront distribution with HTTPS redirect, SPA error redirects (403/404 $\rightarrow$ 200), and CachingOptimized policy.
- Attaches the bucket policy allowing CloudFront service principal exclusive read access.

### 3. Retrieve Your Live CloudFront URL:
Upon completion, Terraform prints the output:
```
frontend_cloudfront_url = "https://d12345abcdef67.cloudfront.net"
```
Open this HTTPS URL in your browser to view your live, globally hosted hospital management system!

---

## 4. Deployment Method B: AWS Management Console (Step-by-Step)

If you prefer deploying via the AWS Console for demonstration or project defense, follow these steps:

### Step 1: Create the Private S3 Bucket
1. Open the **Amazon S3 Console** $\rightarrow$ Click **Create bucket**.
2. **Bucket name**: e.g., `cloudhms-frontend-demo-yourname` *(must be globally unique)*.
3. **AWS Region**: Select `us-east-1`.
4. **Object Ownership**: Leave **ACLs disabled (recommended)**.
5. **Block Public Access settings**: Keep **Block all public access** checked (Do NOT uncheck!).
6. **Bucket Versioning**: Optional / Disabled.
7. **Default encryption**: Server-side encryption with Amazon S3 managed keys (SSE-S3).
8. Click **Create bucket**.

### Step 2: Upload Frontend Assets
1. Click on your newly created bucket $\rightarrow$ Click **Upload**.
2. Drag and drop the contents of the `frontend/` folder:
   - `index.html`
   - `css/` folder (containing `styles.css`)
   - `js/` folder (containing `data.js`, `auth.js`, `api.js`, `app.js`)
   *(Note: Do not upload `serve.js`, which is for local Node development)*
3. Click **Upload**.

### Step 3: Create Amazon CloudFront Distribution with OAC
1. Open the **Amazon CloudFront Console** $\rightarrow$ Click **Create distribution**.
2. **Origin domain**: Click the dropdown and select your S3 bucket (e.g., `cloudhms-frontend-demo-yourname.s3.us-east-1.amazonaws.com`).
3. **Origin access**: Select **Origin access control settings (recommended)**.
   - Click **Create control setting** $\rightarrow$ Name: `cloudhms-oac` $\rightarrow$ Click **Create**.
   - A banner will appear: *"You must update the S3 bucket policy after creating this distribution"*. (We do this in Step 4).
4. **Default cache behavior**:
   - **Viewer protocol policy**: Select **Redirect HTTP to HTTPS**.
   - **Allowed HTTP methods**: `GET, HEAD, OPTIONS`.
   - **Cache policy**: Select `CachingOptimized`.
5. **Web Application Firewall (WAF)**: Select *Do not enable security protections* (to avoid extra AWS charges for academic demo).
6. **Default root object**: Type `index.html`.
7. Click **Create distribution**.

### Step 4: Attach the S3 Bucket Policy
1. On the distribution page, click the **Copy policy** button in the blue banner.
   *(Or use the policy template below, replacing your Bucket Name and Distribution ARN):*
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Sid": "AllowCloudFrontServicePrincipalReadOnly",
         "Effect": "Allow",
         "Principal": {
           "Service": "cloudfront.amazonaws.com"
         },
         "Action": "s3:GetObject",
         "Resource": "arn:aws:s3:::YOUR-BUCKET-NAME/*",
         "Condition": {
           "StringEquals": {
             "AWS:SourceArn": "arn:aws:cloudfront::YOUR-ACCOUNT-ID:distribution/YOUR-DISTRIBUTION-ID"
           }
         }
       }
     ]
   }
   ```
2. Open the **Amazon S3 Console** $\rightarrow$ Go to your bucket $\rightarrow$ **Permissions** tab.
3. Under **Bucket policy**, click **Edit** $\rightarrow$ Paste the policy $\rightarrow$ Click **Save changes**.

### Step 5: Configure SPA Error Pages in CloudFront
1. In CloudFront $\rightarrow$ Click your distribution $\rightarrow$ **Error pages** tab $\rightarrow$ Click **Create custom error response**.
2. **HTTP error code**: Select **403: Forbidden**.
3. **Customize error response**: Yes $\rightarrow$ **Response page path**: `/index.html` $\rightarrow$ **HTTP Response code**: `200: OK`.
4. Click **Create**.
5. Repeat for **404: Not Found** (Path: `/index.html`, Response code: `200: OK`).

---

## 5. Automated Frontend Deployment Script

Whenever you make updates to the HTML, CSS, or JS in [`frontend/`](file:///d:/SATHISH/host/frontend), you can re-deploy and invalidate the CloudFront CDN cache in a single command using [`deploy_frontend.js`](file:///d:/SATHISH/host/deploy_frontend.js):

```powershell
node deploy_frontend.js <YOUR_S3_BUCKET_NAME> [YOUR_CLOUDFRONT_DIST_ID]
```

**Output:**
```
================================================================
 Deploying CloudHMS Frontend to Amazon S3: s3://cloudhms-frontend-demo-a1b2
================================================================
 -> Uploading index.html (text/html)...
 -> Uploading css/styles.css (text/css)...
 -> Uploading js/data.js (application/javascript)...
 -> Uploading js/auth.js (application/javascript)...
 -> Uploading js/api.js (application/javascript)...
 -> Uploading js/app.js (application/javascript)...

✅ Upload complete: 6 files synced to s3://cloudhms-frontend-demo-a1b2

Invalidating CloudFront distribution cache: E12345EXAMPLE...
✅ CloudFront cache invalidation initiated (path: /*)!
================================================================
```

---

## 6. Verification Checklist for Project Evaluation

1. **Verify HTTPS**: Visit `https://your-domain.cloudfront.net`. Ensure the padlock icon appears in the browser bar.
2. **Verify HTTP $\rightarrow$ HTTPS Redirect**: Type `http://your-domain.cloudfront.net` and verify it automatically redirects to `https://`.
3. **Verify S3 Private Isolation**: Visit the direct S3 URL (`https://your-bucket.s3.amazonaws.com/index.html`). Verify that AWS returns **`Access Denied (403)`**, proving zero public exposure.
4. **Verify SPA Routing**: Navigate between Dashboard, Patients, Doctors, and Appointments tabs. Refresh the browser on any tab; verify the page loads cleanly without 404 errors.

---

## 7. Cost Guardrails & Free Tier Guidelines

> [!NOTE]
> - **Amazon S3**: 5 GB Standard storage is 100% free under the AWS Free Tier (our web app is less than 1 MB).
> - **Amazon CloudFront**: 1 TB of data transfer out per month and 10,000,000 HTTP/HTTPS requests per month are **always free**, even after the 12-month Free Tier period!
