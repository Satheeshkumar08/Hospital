# =============================================================================
# Amazon CloudWatch Observability (Logs, Alarms, Dashboard) & AWS Budget
# =============================================================================

# 1. Explicit CloudWatch Log Groups with Cost-Safe 14-Day Retention
resource "aws_cloudwatch_log_group" "backend_api_logs" {
  name              = "/aws/lambda/${aws_lambda_function.backend.function_name}"
  retention_in_days = 14

  tags = {
    Name = "cloudhms-backend-log-group"
  }
}

resource "aws_cloudwatch_log_group" "reminder_worker_logs" {
  name              = "/aws/lambda/${aws_lambda_function.reminder_worker.function_name}"
  retention_in_days = 14

  tags = {
    Name = "cloudhms-reminder-log-group"
  }
}

# 2. CloudWatch Log Metric Filter: Counts Structured JSON "ERROR" Events
resource "aws_cloudwatch_log_metric_filter" "backend_error_filter" {
  name           = "cloudhms-structured-error-count"
  pattern        = "{ $.level = \"ERROR\" }"
  log_group_name = aws_cloudwatch_log_group.backend_api_logs.name

  metric_transformation {
    name          = "BackendStructuredErrors"
    namespace     = "CloudHMS/Backend"
    value         = "1"
    default_value = "0"
  }
}

# 3. CloudWatch Alarms (Alerts via SNS Topic when Threshold Breached)
resource "aws_cloudwatch_metric_alarm" "lambda_errors_alarm" {
  alarm_name          = "cloudhms-lambda-errors-alarm"
  comparison_operator = "GreaterThanOrEqualToThreshold"
  evaluation_periods  = 1
  metric_name         = "Errors"
  namespace           = "AWS/Lambda"
  period              = 60
  statistic           = "Sum"
  threshold           = 1
  alarm_description   = "Triggers when cloudhms-backend-api Lambda records an invocation error"
  treat_missing_data  = "notBreaching"

  dimensions = {
    FunctionName = aws_lambda_function.backend.function_name
  }

  alarm_actions = [aws_sns_topic.appointments.arn]

  tags = {
    Name = "cloudhms-lambda-errors-alarm"
  }
}

resource "aws_cloudwatch_metric_alarm" "structured_error_alarm" {
  alarm_name          = "cloudhms-backend-structured-error-alarm"
  comparison_operator = "GreaterThanOrEqualToThreshold"
  evaluation_periods  = 1
  metric_name         = "BackendStructuredErrors"
  namespace           = "CloudHMS/Backend"
  period              = 60
  statistic           = "Sum"
  threshold           = 1
  alarm_description   = "Triggers when structured JSON ERROR logs appear in CloudWatch"
  treat_missing_data  = "notBreaching"

  alarm_actions = [aws_sns_topic.appointments.arn]

  tags = {
    Name = "cloudhms-structured-error-alarm"
  }
}

resource "aws_cloudwatch_metric_alarm" "apigw_5xx_alarm" {
  alarm_name          = "cloudhms-apigw-5xx-alarm"
  comparison_operator = "GreaterThanOrEqualToThreshold"
  evaluation_periods  = 1
  metric_name         = "5xx"
  namespace           = "AWS/ApiGateway"
  period              = 60
  statistic           = "Sum"
  threshold           = 1
  alarm_description   = "Triggers when API Gateway returns HTTP 5xx server errors"
  treat_missing_data  = "notBreaching"

  dimensions = {
    ApiId = aws_apigatewayv2_api.http_api.id
  }

  alarm_actions = [aws_sns_topic.appointments.arn]

  tags = {
    Name = "cloudhms-apigw-5xx-alarm"
  }
}

# 4. CloudWatch Operational Dashboard
resource "aws_cloudwatch_dashboard" "cloudhms_dashboard" {
  dashboard_name = "CloudHMS-Operations-Dashboard"

  dashboard_body = jsonencode({
    widgets = [
      {
        type   = "metric"
        x      = 0
        y      = 0
        width  = 12
        height = 6
        properties = {
          title   = "Lambda Invocations & Errors"
          region  = var.aws_region
          stat    = "Sum"
          period  = 60
          metrics = [
            ["AWS/Lambda", "Invocations", "FunctionName", aws_lambda_function.backend.function_name],
            [".", "Errors", ".", "."],
            ["CloudHMS/Backend", "BackendStructuredErrors"]
          ]
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 0
        width  = 12
        height = 6
        properties = {
          title   = "API Gateway Requests & 4xx/5xx"
          region  = var.aws_region
          stat    = "Sum"
          period  = 60
          metrics = [
            ["AWS/ApiGateway", "Count", "ApiId", aws_apigatewayv2_api.http_api.id],
            [".", "4xx", ".", "."],
            [".", "5xx", ".", "."]
          ]
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 6
        width  = 12
        height = 6
        properties = {
          title   = "Amazon RDS CPU Utilization (%)"
          region  = var.aws_region
          stat    = "Average"
          period  = 300
          metrics = [
            ["AWS/RDS", "CPUUtilization", "DBInstanceIdentifier", aws_db_instance.mysql.identifier]
          ]
        }
      }
    ]
  })
}

# 5. AWS Monthly Cost Budget Guardrail ($5.00 Limit)
resource "aws_budgets_budget" "monthly_guardrail" {
  count        = var.alert_email != "" ? 1 : 0
  name         = "cloudhms-monthly-budget-5usd"
  budget_type  = "COST"
  limit_amount = "5.0"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.alert_email]
  }
}
