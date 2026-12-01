# =============================================================================
# AWS Lambda Backend Compute (VPC Placement)
# =============================================================================

# Package Lambda function code into a zip archive
data "archive_file" "lambda_zip" {
  type        = "zip"
  source_dir  = "${path.module}/../../backend/lambda"
  output_path = "${path.module}/lambda_function.zip"
  excludes    = ["*.zip", "node_modules/.cache"]
}

resource "aws_lambda_function" "backend" {
  filename         = data.archive_file.lambda_zip.output_path
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256
  function_name    = "cloudhms-backend-api"
  role             = aws_iam_role.lambda_exec.arn
  handler          = "index.handler"
  runtime          = "nodejs20.x"
  timeout          = 30
  memory_size      = 256

  # VPC Configuration: Placed inside private subnets with security group
  vpc_config {
    subnet_ids         = [aws_subnet.private_1.id, aws_subnet.private_2.id]
    security_group_ids = [aws_security_group.lambda_sg.id]
  }

  environment {
    variables = {
      NODE_ENV         = "production"
      DB_SECRET_NAME   = aws_secretsmanager_secret.rds_credentials.name
      RDS_HOSTNAME     = aws_db_instance.mysql.address
      DB_NAME          = var.db_name
      DOCS_BUCKET_NAME = aws_s3_bucket.medical_records.id
      KMS_KEY_ARN      = aws_kms_key.records_key.arn
      SNS_TOPIC_ARN    = aws_sns_topic.appointments.arn
    }
  }

  depends_on = [
    aws_iam_role_policy_attachment.lambda_vpc_access,
    aws_iam_role_policy_attachment.lambda_permissions_attach,
    aws_secretsmanager_secret_version.rds_credentials
  ]

  tags = {
    Name = "cloudhms-lambda-backend"
  }
}
