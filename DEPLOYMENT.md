# Frontend Web Deployment Guide

This guide explains how to deploy the Scalpel Mobile App frontend to AWS S3 and CloudFront.

## Prerequisites

1. **AWS CLI installed and configured**
   ```bash
   # Export the correct AWS profile
   export AWS_PROFILE=ma-dev
   
   # Verify profile is set correctly
   aws sts get-caller-identity
   ```

2. **Terraform infrastructure deployed**
   - The S3 bucket and CloudFront distribution must be created first
   - See `../scalpel-backend-mobile/infra/` for Terraform configuration

3. **Node.js and npm installed**

## Deployment Steps

### 1. Set AWS Profile

**IMPORTANT**: Export the correct AWS profile first:

```bash
export AWS_PROFILE=ma-dev
# Or: export AWS_PROFILE=scalpel-dev-admin

# Verify
aws sts get-caller-identity
```

### 2. Deploy Infrastructure (First Time Only)

```bash
cd ../scalpel-backend-mobile/infra
terraform init
terraform plan
terraform apply
```

This will create:
- S3 bucket: `scalpel-mobile-app-dev`
- CloudFront distribution
- All necessary IAM permissions

### 3. Get Lambda Function URL

After deploying infrastructure, get the Lambda Function URL:

```bash
cd ../scalpel-backend-mobile/infra
terraform output lambda_function_url
```

Copy this URL - you'll need it for the frontend configuration.

### 4. Configure Frontend Environment Variables

Create a `.env.production` file in the `scalpel-mobile-app` directory:

```bash
cd ../scalpel-mobile-app
cp .env.production.example .env.production
```

Edit `.env.production` and set:
- `EXPO_PUBLIC_API_URL` or `EXPO_PUBLIC_LAMBDA_FUNCTION_URL` to your Lambda Function URL
- Cognito configuration (already set with defaults)

### 5. Build the Web App

**Note**: Ensure AWS_PROFILE is set:
```bash
export AWS_PROFILE=ma-dev
```

```bash
cd scalpel-mobile-app
./build-web.sh
```

This will:
- Install dependencies (if needed)
- Build the Expo web app
- Output files to `web-build/` directory

### 6. Deploy to S3

**Note**: Ensure AWS_PROFILE is set:
```bash
export AWS_PROFILE=ma-dev
```

```bash
./deploy-web.sh dev
```

This will:
- Upload all files to S3 bucket `scalpel-mobile-app-dev`
- Set appropriate cache headers
- Clear CloudFront cache for index.html

### 7. Get CloudFront URL

```bash
cd ../scalpel-backend-mobile/infra
terraform output frontend_cloudfront_url
```

This is your production frontend URL!

## Updating Cognito Callback URLs

After deploying, update Cognito callback URLs to include your CloudFront URL:

1. Get CloudFront URL: `terraform output frontend_cloudfront_url`
2. Update `terraform.tfvars` with the new callback URL
3. Run `terraform apply` to update Cognito configuration

## Continuous Deployment

For automated deployments, you can integrate these scripts into GitHub Actions or CI/CD pipelines.

## Troubleshooting

### Build fails
- Make sure `node_modules` exists: `npm install`
- Check Node.js version: `node --version` (should be 18+)

### Deployment fails
- Verify AWS credentials: `aws sts get-caller-identity`
- Check bucket exists: `aws s3 ls s3://scalpel-mobile-app-dev`
- Verify bucket permissions

### CloudFront not updating
- CloudFront cache can take 5-15 minutes to propagate
- Invalidate cache: `aws cloudfront create-invalidation --distribution-id <ID> --paths "/*"`

### Frontend can't connect to backend
- Verify Lambda Function URL is correct in `.env.production`
- Check Lambda Function URL CORS settings allow your CloudFront domain
- Check browser console for CORS errors

