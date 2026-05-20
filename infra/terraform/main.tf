# Terraform Configuration for kidpen.space MVP
# This is a skeleton for AWS infrastructure deployment

terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    supabase = {
      source  = "supabase/supabase"
      version = "~> 1.0"
    }
  }

  # State stored in Terraform Cloud
  backend "remote" {
    organization = "kidpen-space"
    workspaces {
      name = "kidpen-mvp"
    }
  }
}

# ============================================
# Variables
# ============================================
variable "environment" {
  description = "Environment name (staging, production)"
  type        = string
}

variable "region" {
  description = "AWS region"
  type        = string
  default     = "ap-southeast-1" # Singapore for Thailand latency
}

variable "supabase_project_ref" {
  description = "Supabase project reference"
  type        = string
}

variable "supabase_api_key" {
  description = "Supabase API key"
  type        = string
  sensitive   = true
}

# ============================================
# AWS Provider
# ============================================
provider "aws" {
  region = var.region

  tags = {
    Project     = "kidpen-mvp"
    Environment = var.environment
    ManagedBy   = "terraform"
  }
}

# ============================================
# Local Values
# ============================================
locals {
  name_prefix = "kidpen-${var.environment}"
  common_tags = {
    Project     = "kidpen-mvp"
    Environment = var.environment
  }
}

# ============================================
# VPC (Optional - if not using ECS/Fargate defaults)
# ============================================
# TODO: Add VPC configuration if needed for production

# ============================================
# ECS Fargate (for MCP services)
# ============================================
# TODO: Add ECS Fargate configuration for production deployment
# - ECR repositories for each MCP service
# - ECS cluster
# - Task definitions
# - Services

# ============================================
# Application Load Balancer
# ============================================
# TODO: Add ALB configuration for production

# ============================================
# WAF Web ACL Configuration
# ============================================
resource "aws_wafv2_web_acl" "kidpen_waf" {
  name        = "${local.name_prefix}-waf"
  description = "WAF for kidpen.space MVP - Rate limiting, Geo-blocking, SQL injection, XSS protection"
  scope       = "REGIONAL"

  default_action {
    allow {}
  }

  # Rule 1: Rate Limiting - 100 requests per minute per IP
  rule {
    name     = "RateLimitRule"
    priority = 1

    action {
      block {
        custom_response {
          response_code            = 429
          custom_response_body_key  = "rateLimitBody"
        }
      }
    }

    statement {
      rate_based_statement {
        limit              = 100
        evaluation_window_sec = 60
        aggregate_key_type = "IP"

        scope_down_statement {
          not_statement {
            statement {
              byte_match_statement {
                search_pos    = "START"
                text_transformations {
                  transformation = "NONE"
                  type           = "NO_TRANSFORM"
                }
                field_to_match {
                  uri_path {}
                }
                rate_key_pattern = "IP"
                search_string    = "/health"
              }
            }
          }
        }
      }
    }

    visibility_config {
      metric_name = "RateLimitRuleMetric"
      sampled_requests_enabled = true
    }
  }

  # Rule 2: Geo-Blocking - Allow APAC only (Thailand, Singapore, Malaysia, Indonesia, Vietnam, Philippines)
  rule {
    name     = "GeoAllowlistAPAC"
    priority = 2

    action {
      count {}
    }

    statement {
      not_statement {
        statement {
          geo_match_statement {
            country_codes = [
              "TH",  # Thailand
              "SG",  # Singapore
              "MY",  # Malaysia
              "ID",  # Indonesia
              "VN",  # Vietnam
              "PH",  # Philippines
              "LA",  # Laos
              "KH",  # Cambodia
              "MM",  # Myanmar
              "BN",  # Brunei
            ]
          }
        }
      }
    }

    visibility_config {
      metric_name = "GeoAllowlistAPACMetric"
      sampled_requests_enabled = true
    }
  }

  # Rule 3: SQL Injection Blocking
  rule {
    name     = "SQLInjectionRule"
    priority = 3

    action {
      block {
        custom_response {
          response_code            = 400
          custom_response_body_key  = "sqlInjectionBody"
        }
      }
    }

    statement {
      sqli_match_statement {
        field_to_match {
          query_string {}
        }
        text_transformations {
          transformation = "URL_DECODE"
          type           = "URL_DECODE"
        }
        text_transformations {
          transformation = "HTML_ENTITY_DECODE"
          type           = "HTML_ENTITY_DECODE"
        }
        text_transformations {
          transformation = "LOWERCASE"
          type           = "COMPRESS_WHITE_SPACE"
        }
      }
    }

    visibility_config {
      metric_name = "SQLInjectionRuleMetric"
      sampled_requests_enabled = true
    }
  }

  # Rule 4: SQL Injection - Body
  rule {
    name     = "SQLInjectionBodyRule"
    priority = 4

    action {
      block {
        custom_response {
          response_code            = 400
          custom_response_body_key  = "sqlInjectionBody"
        }
      }
    }

    statement {
      sqli_match_statement {
        field_to_match {
          body {}
        }
        text_transformations {
          transformation = "URL_DECODE"
          type           = "URL_DECODE"
        }
        text_transformations {
          transformation = "HTML_ENTITY_DECODE"
          type           = "HTML_ENTITY_DECODE"
        }
      }
    }

    visibility_config {
      metric_name = "SQLInjectionBodyRuleMetric"
      sampled_requests_enabled = true
    }
  }

  # Rule 5: XSS Blocking - Query String
  rule {
    name     = "XSSQueryStringRule"
    priority = 5

    action {
      block {
        custom_response {
          response_code            = 400
          custom_response_body_key  = "xssBody"
        }
      }
    }

    statement {
      xss_match_statement {
        field_to_match {
          query_string {}
        }
        text_transformations {
          transformation = "URL_DECODE"
          type           = "URL_DECODE"
        }
        text_transformations {
          transformation = "HTML_ENTITY_DECODE"
          type           = "HTML_ENTITY_DECODE"
        }
      }
    }

    visibility_config {
      metric_name = "XSSQueryStringRuleMetric"
      sampled_requests_enabled = true
    }
  }

  # Rule 6: XSS Blocking - Body
  rule {
    name     = "XSSBodyRule"
    priority = 6

    action {
      block {
        custom_response {
          response_code            = 400
          custom_response_body_key  = "xssBody"
        }
      }
    }

    statement {
      xss_match_statement {
        field_to_match {
          body {}
        }
        text_transformations {
          transformation = "URL_DECODE"
          type           = "URL_DECODE"
        }
        text_transformations {
          transformation = "HTML_ENTITY_DECODE"
          type           = "HTML_ENTITY_DECODE"
        }
      }
    }

    visibility_config {
      metric_name = "XSSBodyRuleMetric"
      sampled_requests_enabled = true
    }
  }

  # Rule 7: XSS Blocking - URI Path
  rule {
    name     = "XSSPathRule"
    priority = 7

    action {
      block {
        custom_response {
          response_code            = 400
          custom_response_body_key  = "xssBody"
        }
      }
    }

    statement {
      xss_match_statement {
        field_to_match {
          uri_path {}
        }
        text_transformations {
          transformation = "URL_DECODE"
          type           = "URL_DECODE"
        }
      }
    }

    visibility_config {
      metric_name = "XSSPathRuleMetric"
      sampled_requests_enabled = true
    }
  }

  # Rule 8: AWS Managed Rules - Common Protections
  rule {
    name     = "AWSManagedRulesCommonRuleSet"
    priority = 10

    override_action {
      count {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesCommonRuleSet"
        vendor_name = "AWS"
      }
    }

    visibility_config {
      metric_name = "AWSManagedRulesCommonRuleSetMetric"
      sampled_requests_enabled = true
    }
  }

  # Rule 9: AWS Managed Rules - SQL Database Rules
  rule {
    name     = "AWSManagedRulesSQLiRuleSet"
    priority = 11

    override_action {
      count {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesSQLiRuleSet"
        vendor_name = "AWS"
      }
    }

    visibility_config {
      metric_name = "AWSManagedRulesSQLiRuleSetMetric"
      sampled_requests_enabled = true
    }
  }

  # Rule 10: Block known malicious IPs (Reputation List)
  rule {
    name     = "ReputationListRule"
    priority = 12

    action {
      block {
        custom_response {
          response_code            = 403
          custom_response_body_key  = "blockedBody"
        }
      }
    }

    statement {
      ip_set_reference_statement {
        arn = aws_wafv2_ip_set.reputation_list.arn
      }
    }

    visibility_config {
      metric_name = "ReputationListRuleMetric"
      sampled_requests_enabled = true
    }
  }

  visibility_config {
    metric_name = "kidpenWAFMetric"
    sampled_requests_enabled = true
  }
}

# ============================================
# IP Set for Reputation Lists
# ============================================
resource "aws_wafv2_ip_set" "reputation_list" {
  name               = "${local.name_prefix}-reputation-ip-set"
  description        = "Known malicious IP addresses"
  scope              = "REGIONAL"
  ip_address_version = "IPV4"

  addresses = [
    # Tor exit nodes (sample - should be dynamically updated)
    # "192.42.116.16/32",
    # "192.195.80.0/24",
  ]

  tags = merge(local.common_tags, {
    Description = "Malicious IP addresses to block"
  })
}

# ============================================
# WAF Custom Response Bodies
# ============================================
resource "aws_wafv2_web_acl" "kidpen_waf" {
  # ... (see above for full resource)

  custom_response_body {
    key          = "rateLimitBody"
    content_type = "application/json"
    content      = jsonencode({
      error   = "Too many requests"
      message = "Rate limit exceeded. Please try again later."
      code    = "RATE_LIMIT_EXCEEDED"
    })
  }

  custom_response_body {
    key          = "sqlInjectionBody"
    content_type = "application/json"
    content      = jsonencode({
      error   = "Bad request"
      message = "Your request contains potentially harmful content."
      code    = "POTENTIALLY_HARMFUL"
    })
  }

  custom_response_body {
    key          = "xssBody"
    content_type = "application/json"
    content      = jsonencode({
      error   = "Bad request"
      message = "Your request contains potentially harmful content."
      code    = "POTENTIALLY_HARMFUL"
    })
  }

  custom_response_body {
    key          = "blockedBody"
    content_type = "application/json"
    content      = jsonencode({
      error   = "Access denied"
      message = "Your IP address has been blocked due to suspicious activity."
      code    = "ACCESS_DENIED"
    })
  }
}

# ============================================
# ALB Association with WAF
# ============================================
resource "aws_wafv2_web_acl_association" "kidpen_alb_association" {
  resource_arn = aws_lb.kidpen_alb.arn
  web_acl_arn  = aws_wafv2_web_acl.kidpen_waf.arn
}

# ============================================
# Application Load Balancer (placeholder)
# ============================================
resource "aws_lb" "kidpen_alb" {
  name               = "${local.name_prefix}-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb_sg.id]
  subnets           = var.public_subnet_ids

  enable_deletion_protection = var.environment == "production" ? true : false

  tags = merge(local.common_tags, {
    Description = "Application Load Balancer for kidpen.space"
  })
}

# ============================================
# Security Group for ALB
# ============================================
resource "aws_security_group" "alb_sg" {
  name        = "${local.name_prefix}-alb-sg"
  description = "Security group for kidpen ALB"
  vpc_id      = var.vpc_id

  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
    description = "HTTPS from anywhere"
  }

  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
    description = "HTTP from anywhere (redirect to HTTPS)"
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
    description = "Allow all outbound"
  }

  tags = merge(local.common_tags, {
    Name = "${local.name_prefix}-alb-sg"
  })
}

# ============================================
# CloudFront CDN
# ============================================
# TODO: Add CloudFront distribution for static assets

# ============================================
# Outputs
# ============================================
output "environment" {
  description = "Environment name"
  value       = var.environment
}

output "region" {
  description = "AWS region"
  value       = var.region
}

output "waf_web_acl_arn" {
  description = "ARN of the WAF Web ACL"
  value       = aws_wafv2_web_acl.kidpen_waf.arn
}

output "alb_dns_name" {
  description = "DNS name of the ALB"
  value       = aws_lb.kidpen_alb.dns_name
}

# ============================================
# Variables Declaration
# ============================================
variable "vpc_id" {
  description = "VPC ID for security group"
  type        = string
}

variable "public_subnet_ids" {
  description = "Public subnet IDs for ALB"
  type        = list(string)
}