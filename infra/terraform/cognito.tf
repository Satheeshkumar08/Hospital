# =============================================================================
# Amazon Cognito User Pool, Groups, Client & API Gateway JWT Authorizer
# =============================================================================

# 1. Cognito User Pool (Identity Directory)
resource "aws_cognito_user_pool" "main" {
  name = "cloudhms-user-pool"

  # User Attributes
  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]

  password_policy {
    minimum_length    = 8
    require_lowercase = true
    require_numbers   = true
    require_symbols   = false
    require_uppercase = true
  }

  admin_create_user_config {
    allow_admin_create_user_only = false
  }

  account_recovery_setting {
    recovery_mechanism {
      name     = "verified_email"
      priority = 1
    }
  }

  tags = {
    Name = "cloudhms-user-pool"
  }
}

# 2. Cognito User Pool Client (Public SPA Client - No Client Secret)
resource "aws_cognito_user_pool_client" "web" {
  name         = "cloudhms-web-client"
  user_pool_id = aws_cognito_user_pool.main.id

  generate_secret = false # Crucial for browser-based JavaScript apps

  explicit_auth_flows = [
    "ALLOW_USER_PASSWORD_AUTH",
    "ALLOW_USER_SRP_AUTH",
    "ALLOW_REFRESH_TOKEN_AUTH"
  ]

  prevent_user_existence_errors = "ENABLED"
  id_token_validity             = 60 # 60 minutes
  access_token_validity         = 60
  refresh_token_validity        = 30 # 30 days
  token_validity_units {
    id_token      = "minutes"
    access_token  = "minutes"
    refresh_token = "days"
  }
}

# -----------------------------------------------------------------------------
# 3. Cognito User Groups (Role-Based Access Control)
# -----------------------------------------------------------------------------

resource "aws_cognito_user_group" "admin_group" {
  name         = "Administrator"
  user_pool_id = aws_cognito_user_pool.main.id
  description  = "Hospital IT Administrators: manage doctors, users, and audit logs"
  precedence   = 1
}

resource "aws_cognito_user_group" "receptionist_group" {
  name         = "Receptionist"
  user_pool_id = aws_cognito_user_pool.main.id
  description  = "Frontdesk staff: register patients and book appointments"
  precedence   = 2
}

resource "aws_cognito_user_group" "doctor_group" {
  name         = "Doctor"
  user_pool_id = aws_cognito_user_pool.main.id
  description  = "Medical staff: view assigned appointments and HIPAA S3 records"
  precedence   = 3
}

# -----------------------------------------------------------------------------
# 4. Demo Seed Accounts for Academic Evaluation
# -----------------------------------------------------------------------------

# A. Administrator Account
resource "aws_cognito_user" "demo_admin" {
  user_pool_id = aws_cognito_user_pool.main.id
  username     = "admin@stjude.demo"
  password     = "DemoAdmin2026#Pass"

  attributes = {
    email          = "admin@stjude.demo"
    email_verified = "true"
    name           = "Marcus Wright"
  }

  message_action = "SUPPRESS"
}

resource "aws_cognito_user_in_group" "admin_member" {
  user_pool_id = aws_cognito_user_pool.main.id
  group_name   = aws_cognito_user_group.admin_group.name
  username     = aws_cognito_user.demo_admin.username
}

# B. Receptionist Account
resource "aws_cognito_user" "demo_receptionist" {
  user_pool_id = aws_cognito_user_pool.main.id
  username     = "reception@stjude.demo"
  password     = "DemoRecep2026#Pass"

  attributes = {
    email          = "reception@stjude.demo"
    email_verified = "true"
    name           = "Sarah Jenkins"
  }

  message_action = "SUPPRESS"
}

resource "aws_cognito_user_in_group" "receptionist_member" {
  user_pool_id = aws_cognito_user_pool.main.id
  group_name   = aws_cognito_user_group.receptionist_group.name
  username     = aws_cognito_user.demo_receptionist.username
}

# C. Doctor Account
resource "aws_cognito_user" "demo_doctor" {
  user_pool_id = aws_cognito_user_pool.main.id
  username     = "sconnor@stjude.demo"
  password     = "DemoDoc2026#Pass"

  attributes = {
    email          = "sconnor@stjude.demo"
    email_verified = "true"
    name           = "Dr. Sarah Connor, MD"
  }

  message_action = "SUPPRESS"
}

resource "aws_cognito_user_in_group" "doctor_member" {
  user_pool_id = aws_cognito_user_pool.main.id
  group_name   = aws_cognito_user_group.doctor_group.name
  username     = aws_cognito_user.demo_doctor.username
}

# -----------------------------------------------------------------------------
# 5. Amazon API Gateway JWT Authorizer for Cognito
# -----------------------------------------------------------------------------

resource "aws_apigatewayv2_authorizer" "cognito_jwt" {
  api_id           = aws_apigatewayv2_api.http_api.id
  authorizer_type  = "JWT"
  identity_sources = ["$request.header.Authorization"]
  name             = "cloudhms-cognito-authorizer"

  jwt_configuration {
    audience = [aws_cognito_user_pool_client.web.id]
    issuer   = "https://${aws_cognito_user_pool.main.endpoint}"
  }
}
