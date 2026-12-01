# =============================================================================
# IAM Roles & Policies (Least Privilege Principle)
# =============================================================================

# 1. Lambda Trust Relationship
data "aws_iam_policy_document" "lambda_assume_role" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "lambda_exec" {
  name               = "cloudhms-lambda-execution-role"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume_role.json

  tags = {
    Name = "cloudhms-lambda-exec-role"
  }
}

# 2. VPC Network Interface Attachment (AWSLambdaVPCAccessExecutionRole)
resource "aws_iam_role_policy_attachment" "lambda_vpc_access" {
  role       = aws_iam_role.lambda_exec.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

# 3. Least Privilege: Access strictly to CloudHMS Secrets Manager Secret
data "aws_iam_policy_document" "secrets_access" {
  statement {
    sid       = "AllowSecretsManagerRead"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_secretsmanager_secret.rds_credentials.arn]
  }

  statement {
    sid     = "AllowCloudWatchLogging"
    actions = [
      "logs:CreateLogGroup",
      "logs:CreateLogStream",
      "logs:PutLogEvents"
    ]
    resources = ["arn:aws:logs:*:*:*"]
  }
}

resource "aws_iam_policy" "lambda_permissions" {
  name        = "cloudhms-lambda-permissions-policy"
  description = "Permissions for Lambda to read RDS secret and output logs"
  policy      = data.aws_iam_policy_document.secrets_access.json
}

resource "aws_iam_role_policy_attachment" "lambda_permissions_attach" {
  role       = aws_iam_role.lambda_exec.name
  policy_arn = aws_iam_policy.lambda_permissions.arn
}
