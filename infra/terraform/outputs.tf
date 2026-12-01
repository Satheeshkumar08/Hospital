# =============================================================================
# Terraform Outputs: Endpoint URLs & Resource Identifiers
# =============================================================================

output "api_gateway_invoke_url" {
  description = "Public HTTPS Invoke URL for CloudHMS REST API Gateway"
  value       = aws_apigatewayv2_stage.default_stage.invoke_url
}

output "health_check_url" {
  description = "Health probe URL for automated testing"
  value       = "${aws_apigatewayv2_stage.default_stage.invoke_url}api/health"
}

output "rds_endpoint" {
  description = "Private Amazon RDS MySQL database endpoint"
  value       = aws_db_instance.mysql.address
}

output "secrets_manager_secret_name" {
  description = "Name of the secret storing RDS credentials in AWS Secrets Manager"
  value       = aws_secretsmanager_secret.rds_credentials.name
}

output "secrets_manager_secret_arn" {
  description = "ARN of the secret storing RDS credentials in AWS Secrets Manager"
  value       = aws_secretsmanager_secret.rds_credentials.arn
}

output "lambda_function_name" {
  description = "Name of the deployed backend Lambda function"
  value       = aws_lambda_function.backend.function_name
}

output "frontend_cloudfront_url" {
  description = "Public HTTPS CloudFront URL for the CloudHMS Static Web App"
  value       = "https://${aws_cloudfront_distribution.frontend.domain_name}"
}

output "frontend_s3_bucket" {
  description = "Private S3 Bucket Name hosting frontend web assets"
  value       = aws_s3_bucket.frontend.id
}

output "cloudfront_distribution_id" {
  description = "CloudFront Distribution ID (used for cache invalidations)"
  value       = aws_cloudfront_distribution.frontend.id
}

output "cognito_user_pool_id" {
  description = "Amazon Cognito User Pool ID"
  value       = aws_cognito_user_pool.main.id
}

output "cognito_web_client_id" {
  description = "Amazon Cognito Web App Client ID (no client secret)"
  value       = aws_cognito_user_pool_client.web.id
}

output "cognito_issuer_url" {
  description = "JWT Issuer URL for API Gateway verification"
  value       = "https://${aws_cognito_user_pool.main.endpoint}"
}

output "medical_records_s3_bucket" {
  description = "Private S3 Bucket storing HIPAA demo medical records"
  value       = aws_s3_bucket.medical_records.id
}

output "medical_records_kms_key_arn" {
  description = "AWS KMS Customer Managed Key ARN encrypting medical records"
  value       = aws_kms_key.records_key.arn
}

output "sns_appointment_topic_arn" {
  description = "Amazon SNS Topic ARN for appointment notifications"
  value       = aws_sns_topic.appointments.arn
}

output "eventbridge_reminder_rule" {
  description = "Amazon EventBridge Rule Name for automated daily reminders"
  value       = aws_cloudwatch_event_rule.daily_reminders.name
}

output "cloudwatch_log_group_backend" {
  description = "CloudWatch Log Group capturing structured backend logs"
  value       = aws_cloudwatch_log_group.backend_api_logs.name
}

output "cloudwatch_dashboard_name" {
  description = "CloudWatch Operational Dashboard name"
  value       = aws_cloudwatch_dashboard.cloudhms_dashboard.dashboard_name
}

output "cloudwatch_error_alarm_name" {
  description = "CloudWatch Alarm triggered on backend errors"
  value       = aws_cloudwatch_metric_alarm.structured_error_alarm.alarm_name
}
