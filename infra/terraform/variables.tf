# =============================================================================
# Input Variables: CloudHMS Infrastructure
# =============================================================================

variable "aws_region" {
  description = "Target AWS Region for deployment"
  type        = string
  default     = "us-east-1"
}

variable "environment" {
  description = "Environment identifier"
  type        = string
  default     = "demo"
}

variable "db_name" {
  description = "Initial MySQL database name"
  type        = string
  default     = "cloudhms_db"
}

variable "db_username" {
  description = "Master username for Amazon RDS MySQL"
  type        = string
  default     = "cloudhms_admin"
}

variable "db_password" {
  description = "Master password for Amazon RDS MySQL (Stored in AWS Secrets Manager)"
  type        = string
  sensitive   = true
  default     = "DemoPassword2026#Secure"
}

variable "db_instance_class" {
  description = "Amazon RDS instance class (Free Tier eligible)"
  type        = string
  default     = "db.t3.micro"
}

variable "alert_email" {
  description = "Optional email address for receiving SNS appointment confirmation and reminder alerts"
  type        = string
  default     = ""
}
