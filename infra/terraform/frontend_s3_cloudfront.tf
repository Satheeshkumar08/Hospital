# =============================================================================
# Amazon S3 + CloudFront Static Web Hosting with Origin Access Control (OAC)
# Zero Public S3 Exposure: All traffic routed exclusively through CloudFront HTTPS
# =============================================================================

# 1. Random Suffix for Unique Global S3 Bucket Name
resource "random_id" "frontend_bucket_suffix" {
  byte_length = 4
}

# 2. Private S3 Bucket for Frontend Web Assets
resource "aws_s3_bucket" "frontend" {
  bucket        = "cloudhms-frontend-demo-${random_id.frontend_bucket_suffix.hex}"
  force_destroy = true # Allows clean academic teardown without manual file deletion

  tags = {
    Name        = "cloudhms-frontend-bucket"
    Environment = var.environment
  }
}

# 3. Block All Public Access on the S3 Bucket (Defense-in-Depth)
resource "aws_s3_bucket_public_access_block" "frontend" {
  bucket = aws_s3_bucket.frontend.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# 4. S3 Bucket Server-Side Encryption (AES256)
resource "aws_s3_bucket_server_side_encryption_configuration" "frontend" {
  bucket = aws_s3_bucket.frontend.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# 5. CloudFront Origin Access Control (OAC - Modern AWS Standard)
resource "aws_cloudfront_origin_access_control" "frontend_oac" {
  name                              = "cloudhms-frontend-oac-${random_id.frontend_bucket_suffix.hex}"
  description                       = "Origin Access Control granting CloudFront exclusive read access to S3"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# 6. Amazon CloudFront Distribution (Global CDN & HTTPS Delivery)
resource "aws_cloudfront_distribution" "frontend" {
  enabled             = true
  is_ipv6_enabled     = true
  comment             = "CloudHMS Global Content Delivery Network"
  default_root_object = "index.html"

  origin {
    domain_name              = aws_s3_bucket.frontend.bucket_regional_domain_name
    origin_id                = "S3-CloudHMS-Frontend"
    origin_access_control_id = aws_cloudfront_origin_access_control.frontend_oac.id
  }

  default_cache_behavior {
    target_origin_id       = "S3-CloudHMS-Frontend"
    viewer_protocol_policy = "redirect-to-https" # Enforces HTTPS
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]

    # Managed CachingOptimized Policy
    cache_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"

    compress = true
  }

  # SPA Routing: Redirect 403 & 404 to /index.html with HTTP 200
  custom_error_response {
    error_code            = 403
    response_code         = 200
    response_page_path    = "/index.html"
    error_caching_min_ttl = 10
  }

  custom_error_response {
    error_code            = 404
    response_code         = 200
    response_page_path    = "/index.html"
    error_caching_min_ttl = 10
  }

  price_class = "PriceClass_100" # US & Europe edge locations (Lowest cost / Free Tier)

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true # Free SSL certificate (*.cloudfront.net)
  }

  tags = {
    Name = "cloudhms-cloudfront-distribution"
  }
}

# 7. S3 Bucket Policy: Grant Read Access STRICTLY to CloudFront Distribution
resource "aws_s3_bucket_policy" "frontend_oac_policy" {
  bucket = aws_s3_bucket.frontend.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "AllowCloudFrontServicePrincipalReadOnly"
        Effect    = "Allow"
        Principal = {
          Service = "cloudfront.amazonaws.com"
        }
        Action   = "s3:GetObject"
        Resource = "${aws_s3_bucket.frontend.arn}/*"
        Condition = {
          StringEquals = {
            "AWS:SourceArn" = aws_cloudfront_distribution.frontend.arn
          }
        }
      }
    ]
  })

  depends_on = [aws_s3_bucket_public_access_block.frontend]
}

# -----------------------------------------------------------------------------
# 8. Automated Static Asset Uploads with Proper Content-Types
# -----------------------------------------------------------------------------

locals {
  frontend_dir = "${path.module}/../../frontend"
  mime_types = {
    ".html" = "text/html"
    ".css"  = "text/css"
    ".js"   = "application/javascript"
    ".json" = "application/json"
    ".png"  = "image/png"
    ".svg"  = "image/svg+xml"
  }

  # Discover all frontend files recursively
  frontend_files = fileset(local.frontend_dir, "**/*")
}

resource "aws_s3_object" "frontend_assets" {
  for_each = {
    for f in local.frontend_files : f => f
    if !can(regex("serve\\.js$", f)) # Exclude local server script
  }

  bucket = aws_s3_bucket.frontend.id
  key    = each.value
  source = "${local.frontend_dir}/${each.value}"
  etag   = filemd5("${local.frontend_dir}/${each.value}")

  content_type = lookup(
    local.mime_types,
    regex("\\.[^.]+$", each.value),
    "application/octet-stream"
  )

  depends_on = [aws_s3_bucket.frontend]
}
