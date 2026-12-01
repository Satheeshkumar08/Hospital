# =============================================================================
# Terraform Main Configuration: CloudHMS AWS Infrastructure
# =============================================================================

terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.30"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.4"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project          = "CloudHMS"
      Environment      = var.environment
      AcademicProject  = "Final-Year-Demo"
      ManagedBy        = "Terraform"
    }
  }
}
