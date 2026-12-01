# =============================================================================
# AWS Secrets Manager: Encrypted Database Credentials
# =============================================================================

# Random suffix to prevent naming collisions during recreate
resource "random_id" "secret_suffix" {
  byte_length = 4
}

resource "aws_secretsmanager_secret" "rds_credentials" {
  name                    = "cloudhms/rds/mysql-${random_id.secret_suffix.hex}"
  description             = "Secure connection parameters for CloudHMS Amazon RDS MySQL"
  recovery_window_in_days = 0 # Immediate deletion upon terraform destroy

  tags = {
    Name = "cloudhms-rds-secret"
  }
}

resource "aws_secretsmanager_secret_version" "rds_credentials" {
  secret_id = aws_secretsmanager_secret.rds_credentials.id
  secret_string = jsonencode({
    engine   = "mysql"
    host     = aws_db_instance.mysql.address
    port     = 3306
    username = var.db_username
    password = var.db_password
    dbname   = var.db_name
  })
}
