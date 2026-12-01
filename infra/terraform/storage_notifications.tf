# =============================================================================
# Amazon S3 Private Medical Records & Event-Driven Notifications (SNS + EventBridge)
# =============================================================================

# 1. Random Suffix for Private S3 Bucket
resource "random_id" "records_bucket_suffix" {
  byte_length = 4
}

# 2. AWS KMS Customer Managed Key for Medical Records Encryption
resource "aws_kms_key" "records_key" {
  description             = "KMS Key for encrypting HIPAA demo medical records at rest"
  deletion_window_in_days = 7
  enable_key_rotation     = true

  tags = {
    Name = "cloudhms-records-kms-key"
  }
}

resource "aws_kms_alias" "records_key_alias" {
  name          = "alias/cloudhms-records-key"
  target_key_id = aws_kms_key.records_key.key_id
}

# 3. Private Encrypted Amazon S3 Bucket for Medical Documents
resource "aws_s3_bucket" "medical_records" {
  bucket        = "cloudhms-records-private-${random_id.records_bucket_suffix.hex}"
  force_destroy = true # Enables clean academic teardown

  tags = {
    Name = "cloudhms-private-medical-records"
  }
}

# 4. Strict Block Public Access (Zero Public Exposure)
resource "aws_s3_bucket_public_access_block" "medical_records" {
  bucket = aws_s3_bucket.medical_records.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# 5. Server-Side Encryption with KMS
resource "aws_s3_bucket_server_side_encryption_configuration" "medical_records" {
  bucket = aws_s3_bucket.medical_records.id

  rule {
    apply_server_side_encryption_by_default {
      kms_master_key_id = aws_kms_key.records_key.arn
      sse_algorithm     = "aws:kms"
    }
  }
}

# 6. Upload Demo Medical Documents to S3
locals {
  demo_files_dir = "${path.module}/../../backend/demo_files"
  demo_files     = fileset(local.demo_files_dir, "**/*.pdf")
}

resource "aws_s3_object" "sample_records" {
  for_each = local.demo_files

  bucket       = aws_s3_bucket.medical_records.id
  key          = each.value
  source       = "${local.demo_files_dir}/${each.value}"
  etag         = filemd5("${local.demo_files_dir}/${each.value}")
  content_type = "application/pdf"

  # Force KMS server-side encryption on upload
  kms_key_id = aws_kms_key.records_key.arn

  depends_on = [
    aws_s3_bucket.medical_records,
    aws_s3_bucket_server_side_encryption_configuration.medical_records
  ]
}

# -----------------------------------------------------------------------------
# 7. Amazon SNS Notification Topic
# -----------------------------------------------------------------------------

resource "aws_sns_topic" "appointments" {
  name         = "cloudhms-appointment-alerts"
  display_name = "CloudHMS Alert"

  tags = {
    Name = "cloudhms-appointment-alerts-topic"
  }
}

# Optional Email Subscription for Demo Testing
resource "aws_sns_topic_subscription" "email_notification" {
  count     = var.alert_email != "" ? 1 : 0
  topic_arn = aws_sns_topic.appointments.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# -----------------------------------------------------------------------------
# 8. Amazon EventBridge (Scheduled Daily Reminders)
# -----------------------------------------------------------------------------

resource "aws_cloudwatch_event_rule" "daily_reminders" {
  name                = "cloudhms-daily-reminders-rule"
  description         = "Triggers daily automated appointment reminders via Amazon EventBridge"
  schedule_expression = "cron(0 8 * * ? *)" # Runs daily at 08:00 AM UTC

  tags = {
    Name = "cloudhms-daily-reminders"
  }
}

# Reminder Worker Lambda Function
resource "aws_lambda_function" "reminder_worker" {
  filename         = data.archive_file.lambda_zip.output_path
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256
  function_name    = "cloudhms-appointment-reminder-worker"
  role             = aws_iam_role.lambda_exec.arn
  handler          = "reminder.handler"
  runtime          = "nodejs20.x"
  timeout          = 30
  memory_size      = 256

  vpc_config {
    subnet_ids         = [aws_subnet.private_1.id, aws_subnet.private_2.id]
    security_group_ids = [aws_security_group.lambda_sg.id]
  }

  environment {
    variables = {
      DB_SECRET_NAME = aws_secretsmanager_secret.rds_credentials.name
      RDS_HOSTNAME   = aws_db_instance.mysql.address
      DB_NAME        = var.db_name
      SNS_TOPIC_ARN  = aws_sns_topic.appointments.arn
    }
  }

  depends_on = [
    aws_iam_role_policy_attachment.lambda_vpc_access,
    aws_iam_role_policy_attachment.lambda_permissions_attach
  ]

  tags = {
    Name = "cloudhms-reminder-worker"
  }
}

# EventBridge Target
resource "aws_cloudwatch_event_target" "reminder_target" {
  rule      = aws_cloudwatch_event_rule.daily_reminders.name
  target_id = "TriggerReminderLambda"
  arn       = aws_lambda_function.reminder_worker.arn
}

# Lambda Permission for EventBridge Invoke
resource "aws_lambda_permission" "eventbridge_invoke" {
  statement_id  = "AllowEventBridgeInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.reminder_worker.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.daily_reminders.arn
}

# -----------------------------------------------------------------------------
# 9. IAM Permissions for S3 Records & SNS Notifications
# -----------------------------------------------------------------------------

data "aws_iam_policy_document" "s3_and_sns_access" {
  statement {
    sid       = "AllowS3PrivateRecordsAccess"
    actions   = ["s3:GetObject", "s3:PutObject"]
    resources = ["${aws_s3_bucket.medical_records.arn}/*"]
  }

  statement {
    sid       = "AllowKmsDecryption"
    actions   = ["kms:Decrypt", "kms:GenerateDataKey"]
    resources = [aws_kms_key.records_key.arn]
  }

  statement {
    sid       = "AllowSNSPublish"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.appointments.arn]
  }
}

resource "aws_iam_policy" "storage_and_notifications_policy" {
  name        = "cloudhms-storage-notifications-policy"
  description = "Allows Lambda to generate S3 presigned URLs, decrypt KMS keys, and publish SNS notifications"
  policy      = data.aws_iam_policy_document.s3_and_sns_access.json
}

resource "aws_iam_role_policy_attachment" "attach_storage_and_notifications" {
  role       = aws_iam_role.lambda_exec.name
  policy_arn = aws_iam_policy.storage_and_notifications_policy.arn
}
