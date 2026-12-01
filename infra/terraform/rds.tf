# =============================================================================
# Amazon RDS for MySQL Database (Private Subnet Placement)
# =============================================================================

resource "aws_db_instance" "mysql" {
  identifier        = "cloudhms-mysql-db"
  engine            = "mysql"
  engine_version    = "8.0"
  instance_class    = var.db_instance_class # db.t3.micro (Free Tier eligible)
  allocated_storage = 20                    # 20 GB Free Tier maximum
  storage_type      = "gp2"

  db_name  = var.db_name
  username = var.db_username
  password = var.db_password
  port     = 3306

  # Network & Security
  db_subnet_group_name   = aws_db_subnet_group.rds.name
  vpc_security_group_ids = [aws_security_group.rds_sg.id]
  publicly_accessible    = false # ZERO PUBLIC EXPOSURE
  multi_az               = false # Single-AZ for lowest cost

  # Security & Compliance
  storage_encrypted = true

  # Maintenance & Academic Teardown
  auto_minor_version_upgrade = true
  skip_final_snapshot        = true
  deletion_protection        = false

  tags = {
    Name = "cloudhms-mysql-instance"
  }
}
