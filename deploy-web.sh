#!/bin/bash
# Deploy script for Expo web app to S3

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
ENVIRONMENT="${1:-dev}"
BUCKET_NAME="mobile-frontend-${ENVIRONMENT}"
BUILD_DIR="dist"
REGION="eu-west-2"

echo -e "${GREEN}🚀 Deploying frontend to S3${NC}"
echo "Environment: ${ENVIRONMENT}"
echo "Bucket: ${BUCKET_NAME}"
echo "Region: ${REGION}"
echo ""

# Check if build directory exists
if [ ! -d "$BUILD_DIR" ]; then
  echo -e "${YELLOW}⚠️  Build directory '$BUILD_DIR' not found. Building first...${NC}"
  ./build-web.sh
fi

# Check if AWS CLI is installed
if ! command -v aws &> /dev/null; then
  echo -e "${RED}❌ AWS CLI is not installed. Please install it first.${NC}"
  exit 1
fi

# Check AWS credentials
echo -e "${YELLOW}Checking AWS credentials...${NC}"

# Use scalpel-dev-admin profile by default if AWS_PROFILE is not set
if [ -z "$AWS_PROFILE" ]; then
    export AWS_PROFILE=scalpel-dev-admin
    echo -e "${YELLOW}Using default profile: scalpel-dev-admin${NC}"
    echo -e "${YELLOW}To use a different profile, set AWS_PROFILE before running this script${NC}"
fi

if ! aws sts get-caller-identity &>/dev/null; then
    echo -e "${RED}Error: AWS credentials not configured${NC}"
    echo -e "${YELLOW}Please login with: aws sso login --profile scalpel-dev-admin${NC}"
    echo -e "${YELLOW}Or use alias: aws-scalpel-dev-admin${NC}"
    exit 1
fi

AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text 2>/dev/null)
echo -e "${GREEN}AWS Account: ${AWS_ACCOUNT_ID}${NC}"
echo ""

# Check if bucket exists
if ! aws s3 ls "s3://${BUCKET_NAME}" 2>&1 > /dev/null; then
  echo -e "${YELLOW}⚠️  Bucket '${BUCKET_NAME}' does not exist.${NC}"
  echo "Please create it first using Terraform:"
  echo "  cd ../scalpel-backend-mobile/infra"
  echo "  terraform apply"
  exit 1
fi

# Upload files to S3
echo -e "${GREEN}📤 Uploading files to S3...${NC}"
aws s3 sync "${BUILD_DIR}/" "s3://${BUCKET_NAME}/" \
  --region "${REGION}" \
  --delete \
  --exclude "*.map" \
  --cache-control "public, max-age=31536000, immutable" \
  --exclude "index.html" \
  --exclude "*.json"

# Upload index.html with no-cache
echo -e "${GREEN}📤 Uploading index.html with no-cache...${NC}"
aws s3 cp "${BUILD_DIR}/index.html" "s3://${BUCKET_NAME}/index.html" \
  --region "${REGION}" \
  --cache-control "no-cache, no-store, must-revalidate" \
  --content-type "text/html"

# Upload JSON files with appropriate cache
if [ -d "${BUILD_DIR}" ]; then
  echo -e "${GREEN}📤 Uploading JSON files...${NC}"
  aws s3 sync "${BUILD_DIR}/" "s3://${BUCKET_NAME}/" \
    --region "${REGION}" \
    --exclude "*" \
    --include "*.json" \
    --cache-control "public, max-age=3600"
fi

# Optional: Invalidate CloudFront cache
echo ""
echo -e "${YELLOW}Checking for CloudFront distribution...${NC}"
CLOUDFRONT_DIST_ID=$(cd ../scalpel-backend-mobile/infra && terraform output -raw frontend_cloudfront_distribution_id 2>/dev/null || echo "")

if [ -n "$CLOUDFRONT_DIST_ID" ]; then
  echo -e "${GREEN}Invalidating CloudFront cache...${NC}"
  aws cloudfront create-invalidation \
    --distribution-id "$CLOUDFRONT_DIST_ID" \
    --paths "/*" \
    --region "${REGION}" \
    --output json > /dev/null 2>&1 || echo -e "${YELLOW}⚠️  Could not invalidate CloudFront cache (distribution may not exist yet)${NC}"
  echo -e "${GREEN}✓ CloudFront cache invalidation initiated${NC}"
else
  echo -e "${YELLOW}⚠️  CloudFront distribution ID not found. Skipping cache invalidation.${NC}"
  echo "   Run 'terraform output frontend_cloudfront_distribution_id' to get the distribution ID"
fi

echo ""
echo -e "${GREEN}✅ Deployment complete!${NC}"
echo ""
echo "To get the CloudFront URL, run:"
echo "  cd ../scalpel-backend-mobile/infra"
echo "  terraform output frontend_cloudfront_url"
echo ""
echo "Or check the AWS Console for CloudFront distribution."

