# =============================================================================
# Virtual Private Cloud (VPC) & Security Groups
# =============================================================================

data "aws_availability_zones" "available" {
  state = "available"
}

# 1. Dedicated VPC for CloudHMS
resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name = "cloudhms-vpc"
  }
}

# 2. Public Subnets (across 2 Availability Zones)
resource "aws_subnet" "public_1" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.1.0/24"
  availability_zone       = data.aws_availability_zones.available.names[0]
  map_public_ip_on_launch = true

  tags = {
    Name = "cloudhms-public-subnet-1"
  }
}

resource "aws_subnet" "public_2" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.2.0/24"
  availability_zone       = data.aws_availability_zones.available.names[1]
  map_public_ip_on_launch = true

  tags = {
    Name = "cloudhms-public-subnet-2"
  }
}

# 3. Private Subnets for RDS & Lambda Compute
resource "aws_subnet" "private_1" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.10.0/24"
  availability_zone = data.aws_availability_zones.available.names[0]

  tags = {
    Name = "cloudhms-private-subnet-1"
  }
}

resource "aws_subnet" "private_2" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.11.0/24"
  availability_zone = data.aws_availability_zones.available.names[1]

  tags = {
    Name = "cloudhms-private-subnet-2"
  }
}

# 4. Internet Gateway (for VPC egress)
resource "aws_internet_gateway" "igw" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name = "cloudhms-igw"
  }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.igw.id
  }

  tags = {
    Name = "cloudhms-public-rt"
  }
}

resource "aws_route_table_association" "public_1" {
  subnet_id      = aws_subnet.public_1.id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table_association" "public_2" {
  subnet_id      = aws_subnet.public_2.id
  route_table_id = aws_route_table.public.id
}

# 5. RDS DB Subnet Group
resource "aws_db_subnet_group" "rds" {
  name        = "cloudhms-rds-subnet-group"
  description = "Private Subnet Group for Amazon RDS MySQL"
  subnet_ids  = [aws_subnet.private_1.id, aws_subnet.private_2.id]

  tags = {
    Name = "cloudhms-rds-subnet-group"
  }
}

# -----------------------------------------------------------------------------
# Security Groups: Defense-in-Depth
# -----------------------------------------------------------------------------

# Security Group for AWS Lambda Execution inside VPC
resource "aws_security_group" "lambda_sg" {
  name        = "cloudhms-lambda-sg"
  description = "Security Group for AWS Lambda backend execution"
  vpc_id      = aws_vpc.main.id

  egress {
    description = "Allow all outbound traffic to reach RDS and AWS endpoints"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "cloudhms-lambda-sg"
  }
}

# Security Group for Amazon RDS (Port 3306 locked strictly to Lambda SG)
resource "aws_security_group" "rds_sg" {
  name        = "cloudhms-rds-sg"
  description = "Security Group for RDS MySQL - Restrict to Lambda"
  vpc_id      = aws_vpc.main.id

  ingress {
    description     = "Allow MySQL traffic strictly from Lambda functions"
    from_port       = 3306
    to_port         = 3306
    protocol        = "tcp"
    security_groups = [aws_security_group.lambda_sg.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "cloudhms-rds-sg"
  }
}
